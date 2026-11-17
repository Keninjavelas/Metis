import json
import re
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import BenchmarkRun, Project
from app.services.demo_scenarios import get_demo_scenario_by_id
from app.services.golden_outputs_triage import GoldenOutputsTriage
from app.workflows.orchestrator import execute_workflow

_GOLDEN_DIR = Path(__file__).resolve().parents[4] / "docs" / "golden_outputs"


def _load_golden_baseline(scenario_id: str | None) -> dict:
    if not scenario_id or not _GOLDEN_DIR.exists():
        return {}
    prefix = scenario_id.replace("-", "_")
    files = sorted(_GOLDEN_DIR.glob(f"{prefix}*.json"))
    if not files and "fintech" in prefix:
        files = sorted(_GOLDEN_DIR.glob("fintech_01*.json"))
    if not files and "analytics" in prefix:
        files = sorted(_GOLDEN_DIR.glob("analytics_01*.json"))
    if not files and "health" in prefix:
        files = sorted(_GOLDEN_DIR.glob("healthcare_01*.json"))
    baseline: dict = {}
    for file in files:
        try:
            data = json.loads(file.read_text(encoding="utf-8"))
        except Exception:
            continue
        stem = file.stem
        if stem.endswith("_arch"):
            baseline["architecture"] = data
        elif stem.endswith("_reqs"):
            baseline["requirements"] = data
        elif stem.endswith("_risk"):
            baseline["risks"] = data
        elif stem.endswith("_comp"):
            baseline["compliance"] = data
        elif stem.endswith("_delivery"):
            baseline["delivery"] = data
    return baseline


def evaluate_quality(
    agent_outputs: dict,
    mock_score_override: float | None = None,
    *,
    scenario_id: str | None = None,
) -> dict:
    """
    Simulate an LLM grading the architecture outputs based on a deterministic rubric.
    """
    # 1. Correctness: Does it solve the problem?
    has_arch = "architecture" in agent_outputs
    correctness = 1.0 if has_arch else 0.0

    # 2. Completeness: Are all components present?
    expected_keys = ["requirements", "architecture", "risks", "compliance", "cost_modeling", "adrs", "delivery"]
    present_keys = [k for k in expected_keys if k in agent_outputs]
    completeness = len(present_keys) / len(expected_keys) if expected_keys else 0.0

    # 3. Traceability: Do components map back to requirements?
    traceability = 0.0
    text_content = json.dumps(agent_outputs)
    # Looking for explicit traceability markers from the prompt, e.g. [Trace: REQ-1]
    if re.search(r"\[Trace: (REQ|NFR|SVC|RSK|CTL)-\d+\]", text_content):
        traceability = 1.0

    # 4. Governance: Compliance/Risk existing
    governance = 0.0
    if "compliance" in present_keys and "risks" in present_keys:
        governance = 1.0

    # 5. Cost Reasoning
    cost_reasoning = 1.0 if "cost_modeling" in present_keys else 0.0

    total_score = (correctness + completeness + traceability + governance + cost_reasoning) / 5.0
    
    if mock_score_override is not None:
        total_score = mock_score_override

    reasoning = {
        "correctness": "Architecture component is present." if correctness == 1.0 else "Architecture component missing.",
        "completeness": f"Present keys: {', '.join(present_keys)}.",
        "traceability": "Explicit traceability markers found." if traceability == 1.0 else "Missing traceability markers.",
        "governance": "Both risk and compliance sections present." if governance == 1.0 else "Missing risk or compliance section.",
        "cost_reasoning": "Cost component present." if cost_reasoning == 1.0 else "Cost component missing."
    }

    golden = _load_golden_baseline(scenario_id)
    if golden:
        triage = GoldenOutputsTriage().evaluate_divergence(
            scenario_id=scenario_id or "custom",
            golden_output=golden,
            new_output=agent_outputs,
            divergence_metrics={"completeness_delta": round(completeness - 1.0, 3)},
        )
        reasoning["triage"] = f"[{triage['decision'].upper()}] {triage['reason']}"

    return {
        "scores": {
            "correctness": correctness,
            "completeness": completeness,
            "traceability": traceability,
            "governance": governance,
            "cost_reasoning": cost_reasoning
        },
        "total_score": round(total_score, 2),
        "reasoning": reasoning
    }

def run_benchmark_scenario(db: Session, scenario_id: str, organization_id: str) -> BenchmarkRun:
    """
    Run an end-to-end scenario through the orchestrator and score it.
    """
    scenario = get_demo_scenario_by_id(scenario_id)
    if not scenario:
        raise ValueError(f"Unknown scenario {scenario_id}")

    # 1. Create a dummy project for the benchmark
    project = Project(
        organization_id=organization_id,
        name=f"Benchmark: {scenario.title} ({datetime.now(UTC).strftime('%H:%M:%S')})",
        description="Automated benchmark run",
        source_text=scenario.requirements_text,
    )
    db.add(project)
    db.commit()
    db.refresh(project)

    # 2. Execute workflow synchronously for benchmarking
    import asyncio
    run = asyncio.run(execute_workflow(db=db, project=project, organization_id=organization_id))

    # 3. Evaluate Quality
    outputs_dict = {o.agent_name: o.json_output for o in run.agent_outputs}
    evaluation = evaluate_quality(outputs_dict, scenario_id=scenario_id)

    # 4. Detect Regressions
    # Find previous runs for this scenario
    previous_runs = db.query(BenchmarkRun).filter(
        BenchmarkRun.scenario_id == scenario_id,
        BenchmarkRun.organization_id == organization_id,
    ).order_by(BenchmarkRun.created_at.desc()).all()
    
    regression_detected = False
    if previous_runs:
        last_score = previous_runs[0].total_score
        if evaluation["total_score"] < (last_score - 0.05): # 5% drop is a regression
            regression_detected = True

    # 5. Record Benchmark Run
    benchmark = BenchmarkRun(
        organization_id=organization_id,
        scenario_id=scenario_id,
        provider=settings.llm_provider,
        scores=evaluation["scores"],
        total_score=evaluation["total_score"],
        reasoning=evaluation["reasoning"],
        regression_detected=regression_detected,
        workflow_run_id=run.id
    )
    db.add(benchmark)
    db.commit()
    db.refresh(benchmark)
    
    return benchmark
