import asyncio
import json
import time
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.entities import AgentOutput, Project, WorkflowRun
from app.schemas.domain import (
    ADROutput,
    AlternativesOutput,
    ArchitectureOutput,
    ArchitectureReviewOutput,
    BoardroomDebateOutput,
    ComplianceOutput,
    CostModelingOutput,
    DeliveryPlanOutput,
    DepartmentSignOff,
    FirmSignOffLedger,
    PatternSelectionOutput,
    RequirementsExtraction,
    RiskOutput,
    ThreatModelOutput,
)
from app.services.artifacts import ArtifactService, build_payload
from app.services.baseline_service import BaselineService
from app.services.cloud_pricing_catalog import build_prompt_pricing_reference, estimate_architecture_cost
from app.services.llm import generate_or_fallback, stream_completion
from app.services.monte_carlo_cost import MonteCarloCostSimulator
from app.services.network_simulator import NetworkTopologySimulator
from app.services.pattern_engine import engine as pattern_engine
from app.services.personas import AGENT_PERSONAS
from app.services.prompt_refinery import Tier0PromptRefinery
from app.services.streaming_orchestrator import summarize_stage
from app.services.terraform_generator import detect_cloud_provider
from app.services.terraform_generator import generator as terraform_generator
from app.services.terraform_remediation import remediation_engine
from app.services.unified_state_graph import UnifiedStateGraph

PROMPT_VERSION = "1.0.0"
PATTERN_LIBRARY_VERSION = "1.0.0"
WORKFLOW_VERSION = "1.0.0"

COST_RATES = {
    "openai": {"input": 0.15 / 1_000_000, "output": 0.60 / 1_000_000},
    "gemini": {"input": 0.075 / 1_000_000, "output": 0.30 / 1_000_000},
    "anthropic": {"input": 3.00 / 1_000_000, "output": 15.00 / 1_000_000},
}


def _extract_base_monthly_cost(cost_model: CostModelingOutput) -> float:
    """Extract positive monthly base cost from CostModelingOutput, falling back to component sum."""
    if cost_model.estimates:
        primary = float(cost_model.estimates[0].monthly_total or 0.0)
        if primary > 0:
            return primary
        component_sum = sum(
            float(est.breakdown.compute)
            + float(est.breakdown.storage)
            + float(est.breakdown.networking)
            + float(est.breakdown.managed_services)
            for est in cost_model.estimates
        )
        if component_sum > 0:
            return component_sum
    return 150.0


def _extract_boardroom_constraints(synthesis_text: str, debate_responses: dict[str, str]) -> list[str]:
    candidates = [part.strip() for part in synthesis_text.replace("\n", " ").split(".") if part.strip()]
    if not candidates:
        candidates = [resp.strip() for resp in debate_responses.values() if resp.strip()]
    return candidates[:5]


def _as_dict(value: Any) -> dict[str, Any]:
    if value is None:
        return {}
    if isinstance(value, dict):
        return value
    if hasattr(value, "model_dump"):
        return value.model_dump()
    return {}


_STRIDE_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("Spoofing", ("spoof", "impersonat", "credential", "auth bypass", "identity")),
    ("Tampering", ("tamper", "inject", "modif", "integrity", "mitm")),
    ("Repudiation", ("repudiat", "audit", "logging", "non-repudiation", "trace")),
    ("Information Disclosure", ("disclosure", "leak", "exfiltrat", "encrypt", "exposure", "pii", "phi")),
    ("Denial of Service", ("denial of service", "dos", "ddos", "exhaust", "throttl", "availability")),
    ("Elevation of Privilege", ("elevation", "privilege", "escalat", "rbac", "iam", "unauthorized")),
)


def _count_stride_categories(threats: list[Any]) -> int:
    covered: set[str] = set()
    for item in threats:
        entry = _as_dict(item)
        mappings = entry.get("mapping") or []
        corpus = " ".join(
            [
                str(entry.get("title") or ""),
                str(entry.get("description") or ""),
                " ".join(str(m) for m in mappings),
            ]
        ).lower()
        for category, tokens in _STRIDE_KEYWORDS:
            if any(token in corpus for token in tokens):
                covered.add(category)
    return len(covered)


def build_firm_signoff_ledger(
    *,
    engagement_name: str,
    cloud_provider: str,
    architecture: Any,
    network_simulation: dict[str, Any] | None = None,
    adrs: list[dict[str, Any]] | Any | None = None,
    threat_model: Any | None = None,
    compliance: Any | None = None,
    frameworks: list[str] | None = None,
    cost_modeling: Any | None = None,
    monte_carlo: dict[str, Any] | None = None,
    remediation_metadata: dict[str, Any] | None = None,
    artifacts: list[Any] | None = None,
    baseline_registered: bool = True,
    health_score: int | None = None,
    security_score: int | None = None,
    cost_efficiency_score: int | None = None,
) -> FirmSignOffLedger:
    """Build the four-practice departmental sign-off ledger for a Metis workflow run."""
    signed_at = datetime.now(UTC).isoformat()
    provider_label = (cloud_provider or "aws").upper()

    # 1. Systems Architecture Practice
    arch_dict = _as_dict(architecture)
    services = arch_dict.get("services") or []
    datastores = arch_dict.get("datastores") or []
    net = network_simulation or {}
    p50_ms = net.get("estimated_p50_latency_ms")
    p95_ms = net.get("estimated_p95_latency_ms")
    sla = str(net.get("estimated_availability_sla") or "99.95%")
    spof_nodes = net.get("spof_nodes") or []
    adr_list = adrs if isinstance(adrs, list) else ([_as_dict(adrs)] if adrs else [])
    adr_count = len(adr_list)
    latency_passed = bool(net.get("latency_sla_passed", True))
    arch_status = (
        "APPROVED"
        if (len(services) > 0 and latency_passed and (health_score is None or health_score >= 70))
        else "CONDITIONAL"
    )
    latency_summary = (
        f"p50 {p50_ms}ms / p95 {p95_ms}ms"
        if p50_ms is not None and p95_ms is not None
        else "critical-path verified"
    )
    spof_clause = (
        f" ({len(spof_nodes)} SPOF advisory flagged)"
        if spof_nodes
        else " with zero critical SPOFs"
    )
    arch_signoff = DepartmentSignOff(
        department="Systems Architecture Practice",
        lead_persona="Principal Systems Architect",
        status=arch_status,
        deliverable_summary=(
            f"Generated {len(services)} services and {len(datastores)} datastores on {provider_label} "
            f"targeting {sla} availability ({latency_summary}){spof_clause}, backed by {adr_count} ADR record(s)."
        ),
        key_metric=f"{latency_summary} · {sla} SLA · {len(services)} services",
        signed_at=signed_at,
    )

    # 2. Security & Compliance Practice
    threat_dict = _as_dict(threat_model)
    threats = threat_dict.get("threat_inventory") or []
    stride_count = _count_stride_categories(threats)
    comp_dict = _as_dict(compliance)
    comp_frameworks = comp_dict.get("frameworks") or []
    fw_names = [
        str(fw.get("name"))
        for fw in comp_frameworks
        if isinstance(fw, dict) and fw.get("name")
    ]
    if not fw_names and frameworks:
        fw_names = [str(fw) for fw in frameworks if str(fw).strip()]
    control_count = sum(
        len(fw.get("controls") or []) for fw in comp_frameworks if isinstance(fw, dict)
    )
    gap_count = sum(
        len(fw.get("gaps") or []) for fw in comp_frameworks if isinstance(fw, dict)
    )
    fw_display = ", ".join(fw_names[:4]) if fw_names else "Baseline Cloud Controls"
    sec_status = (
        "APPROVED"
        if (len(threats) > 0 and (security_score is None or security_score >= 70) and gap_count <= 2)
        else "CONDITIONAL"
    )
    sec_signoff = DepartmentSignOff(
        department="Security & Compliance Practice",
        lead_persona="Lead Security Engineer",
        status=sec_status,
        deliverable_summary=(
            f"Completed {stride_count}/6 STRIDE threat coverage across {len(threats)} threat scenarios "
            f"and verified {control_count} regulatory controls ({fw_display}) with {gap_count} open gap(s)."
        ),
        key_metric=f"{stride_count}/6 STRIDE · {control_count} controls ({fw_display})",
        signed_at=signed_at,
    )

    # 3. FinOps & Cloud Economics Practice
    cost_dict = _as_dict(cost_modeling)
    estimates = cost_dict.get("estimates") or []
    primary_est = estimates[0] if estimates and isinstance(estimates[0], dict) else {}
    mc = monte_carlo or cost_dict.get("monte_carlo") or {}
    monthly_total = float(primary_est.get("monthly_total") or mc.get("base_monthly_usd") or 0.0)
    p50_usd = float(mc.get("p50_estimated_usd") or monthly_total)
    p90_usd = float(mc.get("p90_worst_case_usd") or monthly_total)
    p99_usd = float(mc.get("p99_spike_case_usd") or p90_usd)
    num_sims = int(mc.get("num_simulations") or 10000)
    finops_status = (
        "APPROVED"
        if (monthly_total > 0 and p90_usd >= p50_usd and (cost_efficiency_score is None or cost_efficiency_score >= 65))
        else "CONDITIONAL"
    )
    finops_signoff = DepartmentSignOff(
        department="FinOps & Cloud Economics Practice",
        lead_persona="FinOps Director",
        status=finops_status,
        deliverable_summary=(
            f"Grounded {provider_label} SKU baseline at ${monthly_total:,.0f}/mo with "
            f"{num_sims:,}-iteration Monte Carlo traffic-shock bounds "
            f"(p50 ${p50_usd:,.0f} / p90 ${p90_usd:,.0f} / p99 ${p99_usd:,.0f})."
        ),
        key_metric=f"${monthly_total:,.0f}/mo · p50 ${p50_usd:,.0f} / p90 ${p90_usd:,.0f} / p99 ${p99_usd:,.0f}",
        signed_at=signed_at,
    )

    # 4. Platform & SRE Delivery Practice
    rem = remediation_metadata or {}
    tf_valid = bool(rem.get("valid", False))
    iterations = int(rem.get("iterations") or 0)
    pass_label = f"{iterations} pass" if iterations == 1 else f"{iterations} passes"
    artifact_count = len(artifacts or [])
    platform_status = "APPROVED" if tf_valid else "CONDITIONAL"
    platform_signoff = DepartmentSignOff(
        department="Platform & SRE Delivery Practice",
        lead_persona="Platform & Guardian Lead",
        status=platform_status,
        deliverable_summary=(
            f"Completed {pass_label} of terraform validate -json self-healing verification, "
            f"packaged multi-target deployment artifacts (HCL, Kubernetes/ArgoCD, Docker Compose, "
            f"state-diff rollback; {artifact_count} total), and "
            f"{'registered' if baseline_registered else 'queued'} the Guardian drift baseline."
        ),
        key_metric=(
            f"HCL {'Validated' if tf_valid else 'Needs Review'} ({pass_label}) · "
            f"Drift Baseline {'Active' if baseline_registered else 'Pending'}"
        ),
        signed_at=signed_at,
    )

    departments = [arch_signoff, sec_signoff, finops_signoff, platform_signoff]
    overall_status = "APPROVED" if all(d.status == "APPROVED" for d in departments) else "CONDITIONAL"
    return FirmSignOffLedger(
        engagement_name=engagement_name,
        cloud_provider=cloud_provider or "aws",
        overall_status=overall_status,
        departments=departments,
        generated_at=signed_at,
    )


async def _run_boardroom_debate(
    *,
    db: Session,
    project: Project,
    organization_id: str | None,
    api_key: str | None,
    provider_name: str | None,
    architecture_context: dict,
    stream_queue: asyncio.Queue | None,
) -> tuple[BoardroomDebateOutput, int]:
    debate_start = time.time()
    if stream_queue is not None:
        await stream_queue.put({"type": "stage", "content": "[DEBATE ROUND] Assembling the virtual boardroom..."})
        await asyncio.sleep(0.5)

    debate_responses: dict[str, str] = {}
    for agent_key, persona in AGENT_PERSONAS.items():
        if stream_queue is not None:
            await stream_queue.put({"type": "thought", "content": f"{persona['name']} is speaking..."})
        prompt = (
            f"Project Brief: {project.source_text}\n"
            f"Context: {json.dumps(architecture_context)}\n"
            f"As {persona['name']}, give your architectural recommendation based on this context."
        )
        full_response = ""
        async for token in stream_completion(
            db=db,
            prompt=prompt,
            system=persona["system_prompt"],
            is_demo=project.is_demo,
            organization_id=organization_id,
            api_key=api_key,
            provider_name=provider_name,
            simulate_delay=stream_queue is not None,
        ):
            full_response += token
            if stream_queue is not None:
                await stream_queue.put({"type": "token", "content": f"[{persona['name']}] {token}"})

        debate_responses[agent_key] = full_response.strip()
        if stream_queue is not None:
            await stream_queue.put({"type": "token", "content": "\n\n"})
            await asyncio.sleep(0.2)

    if stream_queue is not None:
        await stream_queue.put({"type": "thought", "content": "Chairperson is synthesizing the debate..."})

    synthesis_prompt = (
        "You are a neutral Chairperson.\n"
        f"The Architect said: {debate_responses.get('architect', '')}\n"
        f"The Security Officer said: {debate_responses.get('security', '')}\n"
        f"The FinOps Analyst said: {debate_responses.get('finops', '')}\n"
        "Synthesize a final compromise architecture with concrete design constraints."
    )
    chairperson_synthesis = ""
    async for token in stream_completion(
        db=db,
        prompt=synthesis_prompt,
        system="You are the neutral Chairperson. Provide a concise summary of the compromise.",
        is_demo=project.is_demo,
        organization_id=organization_id,
        api_key=api_key,
        provider_name=provider_name,
        simulate_delay=stream_queue is not None,
    ):
        chairperson_synthesis += token
        if stream_queue is not None:
            await stream_queue.put({"type": "token", "content": f"[Chairperson] {token}"})

    if stream_queue is not None:
        await stream_queue.put({"type": "thought", "content": "Formalizing the architecture output..."})

    critiques = [
        f"{AGENT_PERSONAS[key]['name']}: {resp}"
        for key, resp in debate_responses.items()
        if resp
    ]
    constraints = _extract_boardroom_constraints(chairperson_synthesis.strip(), debate_responses)
    debate_output = BoardroomDebateOutput(
        transcript=debate_responses,
        chairperson_synthesis=chairperson_synthesis.strip(),
        constraints=constraints,
        critiques=critiques,
    )
    duration_ms = int((time.time() - debate_start) * 1000)
    return debate_output, duration_ms


async def execute_workflow(
    *,
    db: Session,
    project: Project,
    run_id: str | None = None,
    organization_id: str | None = None,
    selected_stages: list[str] | None = None,
    api_key: str | None = None,
    provider_name: str | None = None,
    stream_queue: asyncio.Queue | None = None,
    hackathon_mode: bool = False,
) -> WorkflowRun:
    start_time_total = time.time()

    if run_id:
        workflow_run = db.scalar(
            select(WorkflowRun)
            .options(selectinload(WorkflowRun.agent_outputs), selectinload(WorkflowRun.artifacts))
            .where(WorkflowRun.id == run_id)
        )
        if not workflow_run:
            workflow_run = WorkflowRun(id=run_id, project_id=project.id, status="running")
            db.add(workflow_run)
    else:
        workflow_run = WorkflowRun(project_id=project.id, status="running", version=1)
        db.add(workflow_run)

    workflow_run.prompt_version = PROMPT_VERSION
    workflow_run.pattern_library_version = PATTERN_LIBRARY_VERSION
    workflow_run.workflow_version = WORKFLOW_VERSION

    db.commit()
    db.refresh(workflow_run)

    # Refresh learned constraint weights from DB before executing stages
    try:
        pattern_engine.load_persisted_weights(db, organization_id=organization_id)
    except Exception:
        pass

    # Refine brief constraints before running requirements stage
    refined_plan = Tier0PromptRefinery.refine_brief(project.source_text)

    stages = [
        ("requirements", RequirementsExtraction, lambda ctx: {"prompt_refinement": refined_plan}),
        ("pattern_selection", PatternSelectionOutput, lambda ctx: {"requirements": ctx["requirements"].model_dump()}),
        (
            "architecture",
            ArchitectureOutput,
            lambda ctx: {
                "requirements": ctx["requirements"].model_dump(),
                "patterns": ctx["pattern_selection"].model_dump(),
                "prompt_refinement": refined_plan,
                "boardroom_debate": ctx["boardroom_debate"].model_dump() if "boardroom_debate" in ctx else {},
            },
        ),
        (
            "review",
            ArchitectureReviewOutput,
            lambda ctx: {
                "architecture": ctx["architecture"].model_dump(),
                "patterns": ctx["pattern_selection"].model_dump(),
            },
        ),
        (
            "alternatives",
            AlternativesOutput,
            lambda ctx: {
                "architecture": ctx["architecture"].model_dump(),
                "patterns": ctx["pattern_selection"].model_dump(),
            },
        ),
        (
            "cost_modeling",
            CostModelingOutput,
            lambda ctx: {
                "architecture": ctx["architecture"].model_dump(),
                "patterns": ctx["pattern_selection"].model_dump(),
                "sku_pricing_reference": build_prompt_pricing_reference(
                    getattr(ctx["architecture"], "infrastructure_provider", None)
                ),
            },
        ),
        ("risks", RiskOutput, lambda ctx: {"patterns": ctx["pattern_selection"].model_dump()}),
        (
            "threat_modeling",
            ThreatModelOutput,
            lambda ctx: {
                "architecture": ctx["architecture"].model_dump(),
                "risks": ctx["risks"].model_dump() if "risks" in ctx else {},
                "patterns": ctx["pattern_selection"].model_dump(),
                "boardroom_debate": ctx["boardroom_debate"].model_dump() if "boardroom_debate" in ctx else {},
            },
        ),
        (
            "adrs",
            ADROutput,
            lambda ctx: {
                "architecture": ctx["architecture"].model_dump(),
                "alternatives": ctx["alternatives"].model_dump() if "alternatives" in ctx else {},
                "patterns": ctx["pattern_selection"].model_dump(),
                "boardroom_debate": ctx["boardroom_debate"].model_dump() if "boardroom_debate" in ctx else {},
            },
        ),
        (
            "compliance",
            ComplianceOutput,
            lambda ctx: {
                "architecture": ctx["architecture"].model_dump(),
                "risks": ctx["risks"].model_dump(),
                "patterns": ctx["pattern_selection"].model_dump(),
                "frameworks": list(project.frameworks or []),
                "boardroom_debate": ctx["boardroom_debate"].model_dump() if "boardroom_debate" in ctx else {},
            },
        ),
        (
            "delivery",
            DeliveryPlanOutput,
            lambda ctx: {
                "architecture": ctx["architecture"].model_dump(),
                "patterns": ctx["pattern_selection"].model_dump(),
                "boardroom_debate": ctx["boardroom_debate"].model_dump() if "boardroom_debate" in ctx else {},
            },
        ),
    ]

    if selected_stages:
        valid_stage_names = {stage[0] for stage in stages}
        invalid_stages = set(selected_stages) - valid_stage_names
        if invalid_stages:
            raise ValueError(f"Invalid stages selected: {invalid_stages}. Valid stages: {valid_stage_names}")
        stages = [stage for stage in stages if stage[0] in selected_stages]

    stage_outputs: dict[str, object] = {}
    total_tokens = {"input": 0, "output": 0}
    stage_timings: dict[str, int] = {}
    execution_modes: dict[str, str] = {}
    fallback_reasons: dict[str, str] = {}
    existing_outputs = {output.agent_name: output for output in workflow_run.agent_outputs}
    if "boardroom_debate" in existing_outputs:
        stage_outputs["boardroom_debate"] = BoardroomDebateOutput.model_validate(
            existing_outputs["boardroom_debate"].json_output
        )
    stage_outputs["prompt_refinement"] = refined_plan
    if "prompt_refinement" not in existing_outputs:
        db.add(
            AgentOutput(
                workflow_run_id=workflow_run.id,
                agent_name="prompt_refinement",
                json_output=refined_plan,
                execution_time_ms={"total": 0},
                token_count={"input": 0, "output": 0},
            )
        )
        db.commit()

    try:
        for stage_name, response_model, context_fn in stages:
            if stage_name in existing_outputs:
                stage_outputs[stage_name] = response_model.model_validate(existing_outputs[stage_name].json_output)
                continue

            stage_start = time.time()

            if stage_name == "architecture" and not hackathon_mode and "boardroom_debate" not in stage_outputs:
                debate_output, debate_ms = await _run_boardroom_debate(
                    db=db,
                    project=project,
                    organization_id=organization_id,
                    api_key=api_key,
                    provider_name=provider_name,
                    architecture_context=context_fn(stage_outputs),
                    stream_queue=stream_queue,
                )
                stage_outputs["boardroom_debate"] = debate_output
                stage_timings["boardroom_debate"] = debate_ms
                db.add(
                    AgentOutput(
                        workflow_run_id=workflow_run.id,
                        agent_name="boardroom_debate",
                        json_output=debate_output.model_dump(),
                        execution_time_ms={"total": debate_ms},
                        token_count={"input": 0, "output": 0},
                    )
                )
                db.commit()
            elif stream_queue and not hackathon_mode:
                await stream_queue.put({"type": "stage", "content": f"Starting: {stage_name.upper()}", "stage": stage_name})
                thoughts = [
                    f"Analyzing context for {stage_name}...",
                    f"Retrieving best practices for {stage_name}...",
                    f"Constructing solution for {stage_name}...",
                ]
                await stream_queue.put({"type": "thought", "content": thoughts[hash(stage_name) % len(thoughts)]})

            result, metadata = await generate_or_fallback(
                db=db,
                task_name=stage_name,
                brief=project.source_text,
                response_model=response_model,
                context=context_fn(stage_outputs),
                is_demo=project.is_demo,
                organization_id=organization_id,
                api_key=api_key,
                provider_name=provider_name,
                stream_queue=None if hackathon_mode else stream_queue,
            )

            if stream_queue:
                if hackathon_mode:
                    await stream_queue.put(
                        {
                            "type": "stage_summary",
                            "stage": stage_name,
                            "summary": summarize_stage(stage_name, result),
                        }
                    )
                else:
                    await stream_queue.put({"type": "stage", "content": f"Completed: {stage_name.upper()}", "stage": stage_name})

            stage_end = time.time()
            duration_ms = int((stage_end - stage_start) * 1000)
            stage_timings[stage_name] = duration_ms

            tokens = metadata.get("token_count", {"input": 0, "output": 0})
            total_tokens["input"] += tokens.get("input", 0)
            total_tokens["output"] += tokens.get("output", 0)

            if not workflow_run.provider_used:
                workflow_run.provider_used = metadata.get("provider_name")
            stage_mode = str(metadata.get("execution_mode") or "deterministic")
            execution_modes[stage_name] = stage_mode
            if metadata.get("fallback_reason"):
                fallback_reasons[stage_name] = str(metadata["fallback_reason"])
                workflow_run.provider_used = f"{metadata.get('attempted_provider', 'llm')}->deterministic_fallback"

            if stage_name == "cost_modeling":
                arch_out = stage_outputs.get("architecture")
                sku_est = (
                    estimate_architecture_cost(
                        arch_out,
                        provider=getattr(arch_out, "infrastructure_provider", None),
                    )
                    if arch_out is not None
                    else None
                )
                base_monthly_cost = _extract_base_monthly_cost(result)
                comp_breakdown: dict[str, float] | None = None
                if getattr(result, "estimates", None):
                    bd = result.estimates[0].breakdown
                    comp_breakdown = {
                        "compute": float(bd.compute),
                        "storage": float(bd.storage),
                        "networking": float(bd.networking),
                        "managed_services": float(bd.managed_services),
                    }
                elif sku_est:
                    comp_breakdown = sku_est["monte_carlo_components"]

                mc_sim = MonteCarloCostSimulator.run_simulation(
                    base_monthly_cost,
                    num_simulations=10000,
                    component_breakdown=comp_breakdown,
                )
                result.monte_carlo = mc_sim
                if stream_queue and not hackathon_mode:
                    await stream_queue.put(
                        {
                            "type": "thought",
                            "content": (
                                "Monte Carlo 10k cost sim: "
                                f"base=${base_monthly_cost:.2f} "
                                f"P50=${mc_sim['p50_estimated_usd']} "
                                f"P90=${mc_sim['p90_worst_case_usd']} "
                                f"P99=${mc_sim['p99_spike_case_usd']}"
                            ),
                        }
                    )

            stage_exec_meta: dict[str, Any] = {
                "total": duration_ms,
                "execution_mode": stage_mode,
            }
            if metadata.get("fallback_reason"):
                stage_exec_meta["fallback_reason"] = metadata["fallback_reason"]

            db.add(
                AgentOutput(
                    workflow_run_id=workflow_run.id,
                    agent_name=stage_name,
                    json_output=result.model_dump(),
                    execution_time_ms=stage_exec_meta,
                    token_count=tokens,
                )
            )
            stage_outputs[stage_name] = result

            if stage_name == "architecture":
                svc_list = getattr(result, "services", [])
                net_sim = NetworkTopologySimulator.simulate_topology(
                    svc_list,
                    datastores=getattr(result, "datastores", []),
                    connections=getattr(result, "connections", []),
                )
                stage_outputs["network_simulation"] = net_sim
                db.add(
                    AgentOutput(
                        workflow_run_id=workflow_run.id,
                        agent_name="network_simulation",
                        json_output=net_sim,
                        execution_time_ms={"total": 0},
                        token_count={"input": 0, "output": 0},
                    )
                )
                if stream_queue and not hackathon_mode:
                    await stream_queue.put(
                        {
                            "type": "thought",
                            "content": (
                                "Network topology simulation: "
                                f"P99 latency {net_sim['estimated_p99_latency_ms']}ms "
                                f"(SLA {net_sim.get('estimated_availability_sla', '99.95%')}, "
                                f"SPOFs: {len(net_sim.get('spof_nodes') or [])})"
                            ),
                        }
                    )

            db.commit()

        if "review" in stage_outputs:
            review = stage_outputs["review"]
            workflow_run.health_score = review.scores.health
            workflow_run.security_score = review.scores.security
            workflow_run.scalability_score = review.scores.scalability
            workflow_run.reliability_score = review.scores.reliability
            workflow_run.cost_efficiency_score = review.scores.cost_efficiency
            workflow_run.maintainability_score = review.scores.maintainability

        if "cost_modeling" in stage_outputs:
            cost_model = stage_outputs["cost_modeling"]
            if cost_model.estimates:
                workflow_run.estimated_monthly_cost = cost_model.estimates[0].monthly_total
                workflow_run.estimated_annual_cost = cost_model.estimates[0].annual_total
                breakdown = {estimate.provider: estimate.model_dump() for estimate in cost_model.estimates}
                if cost_model.monte_carlo:
                    breakdown["monte_carlo"] = cost_model.monte_carlo
                workflow_run.cost_breakdown = breakdown
            elif cost_model.monte_carlo:
                workflow_run.cost_breakdown = {"monte_carlo": cost_model.monte_carlo}

        if "threat_modeling" in stage_outputs:
            workflow_run.threat_model = stage_outputs["threat_modeling"].model_dump()

        if "adrs" in stage_outputs:
            workflow_run.adrs = [stage_outputs["adrs"].model_dump()]

        if "alternatives" in stage_outputs:
            workflow_run.alternatives = stage_outputs["alternatives"].model_dump().get("options", [])

        requirements = stage_outputs["requirements"]
        architecture = stage_outputs["architecture"]
        risks = stage_outputs["risks"]
        compliance = stage_outputs["compliance"]
        delivery = stage_outputs["delivery"]

        infra_provider = detect_cloud_provider(architecture, requirements, project.source_text)
        remediation_metadata: dict[str, Any] = (
            existing_outputs["terraform_remediation"].json_output
            if "terraform_remediation" in existing_outputs
            and isinstance(existing_outputs["terraform_remediation"].json_output, dict)
            else {}
        )
        baseline_registered = bool(workflow_run.artifacts)

        if not workflow_run.artifacts:
            if getattr(architecture, "infrastructure_provider", "").strip().lower() != infra_provider:
                architecture.infrastructure_provider = infra_provider

            raw_hcl = terraform_generator.generate(
                architecture=architecture,
                requirements=requirements,
                provider=infra_provider,
            )
            remediation_start = time.time()
            remediation_result = await remediation_engine.apply_remediation(
                raw_hcl,
                db=db,
                organization_id=organization_id,
                api_key=api_key,
                provider_name=provider_name,
                is_demo=project.is_demo,
                stream_queue=None if hackathon_mode else stream_queue,
                max_iterations=3,
            )
            stage_timings["terraform_remediation"] = int((time.time() - remediation_start) * 1000)
            remediation_metadata = {
                "valid": remediation_result.get("valid", False),
                "clean": remediation_result.get("clean", False),
                "applied": remediation_result.get("applied", False),
                "iterations": remediation_result.get("iterations", 0),
                "remediation_trace": remediation_result.get("remediation_trace", []),
                "final_validation": remediation_result.get("final_validation", {}),
            }
            db.add(
                AgentOutput(
                    workflow_run_id=workflow_run.id,
                    agent_name="terraform_remediation",
                    json_output=remediation_metadata,
                    execution_time_ms={"total": stage_timings["terraform_remediation"]},
                    token_count={"input": 0, "output": 0},
                )
            )

            payload = build_payload(
                requirements,
                architecture,
                risks,
                compliance,
                delivery,
                cost_modeling=stage_outputs.get("cost_modeling"),
                boardroom_debate=stage_outputs.get("boardroom_debate"),
                terraform_remediation=remediation_metadata,
            )
            artifact_service = ArtifactService(db)
            artifact_start = time.time()
            artifact_service.generate_all(
                workflow_run=workflow_run,
                project_name=project.name,
                payload=payload,
                terraform_code_override=remediation_result.get("modified_code"),
                remediation_report=remediation_result,
            )
            stage_timings["artifacts"] = int((time.time() - artifact_start) * 1000)

            baseline_snapshot = {
                "provider": infra_provider,
                "workflow_run_id": workflow_run.id,
                "resources": {
                    "services": {
                        (svc.get("name") if isinstance(svc, dict) else getattr(svc, "name", f"svc-{idx}")): (
                            svc if isinstance(svc, dict) else svc.model_dump()
                        )
                        for idx, svc in enumerate(architecture.services or [])
                    },
                    "datastores": {
                        (ds.get("name") if isinstance(ds, dict) else str(ds)): (
                            ds if isinstance(ds, dict) else {"name": str(ds)}
                        )
                        for ds in (architecture.datastores or [])
                    },
                    "vpc": {"main": {"cidr_block": "10.0.0.0/16"}},
                },
            }
            BaselineService(db).save_snapshot(project.id, infra_provider, baseline_snapshot)
            baseline_registered = True

            usg = UnifiedStateGraph.build_from_run(
                requirements=requirements.model_dump() if hasattr(requirements, "model_dump") else {},
                architecture=architecture.model_dump() if hasattr(architecture, "model_dump") else {},
                risks=risks.model_dump() if hasattr(risks, "model_dump") else {},
                compliance=compliance.model_dump() if hasattr(compliance, "model_dump") else {},
                adrs=workflow_run.adrs,
                terraform_hcl=remediation_result.get("modified_code") or raw_hcl,
            )
            db.add(
                AgentOutput(
                    workflow_run_id=workflow_run.id,
                    agent_name="unified_state_graph",
                    json_output=usg,
                    execution_time_ms={"total": 0},
                    token_count={"input": 0, "output": 0},
                )
            )

        net_sim_data = stage_outputs.get("network_simulation")
        if net_sim_data is None and "network_simulation" in existing_outputs:
            net_sim_data = existing_outputs["network_simulation"].json_output
        if net_sim_data is None:
            net_sim_data = NetworkTopologySimulator.simulate_topology(
                getattr(architecture, "services", []),
                datastores=getattr(architecture, "datastores", []),
                connections=getattr(architecture, "connections", []),
            )

        signoff_ledger = build_firm_signoff_ledger(
            engagement_name=project.name,
            cloud_provider=infra_provider,
            architecture=architecture,
            network_simulation=net_sim_data if isinstance(net_sim_data, dict) else {},
            adrs=workflow_run.adrs,
            threat_model=stage_outputs.get("threat_modeling") or workflow_run.threat_model,
            compliance=compliance,
            frameworks=list(project.frameworks or []),
            cost_modeling=stage_outputs.get("cost_modeling"),
            monte_carlo=(workflow_run.cost_breakdown or {}).get("monte_carlo"),
            remediation_metadata=remediation_metadata,
            artifacts=list(workflow_run.artifacts or []),
            baseline_registered=baseline_registered,
            health_score=workflow_run.health_score,
            security_score=workflow_run.security_score,
            cost_efficiency_score=workflow_run.cost_efficiency_score,
        )
        signoff_payload = signoff_ledger.model_dump()
        existing_signoff = existing_outputs.get("firm_signoffs")
        if existing_signoff is not None:
            existing_signoff.json_output = signoff_payload
        else:
            db.add(
                AgentOutput(
                    workflow_run_id=workflow_run.id,
                    agent_name="firm_signoffs",
                    json_output=signoff_payload,
                    execution_time_ms={"total": 0},
                    token_count={"input": 0, "output": 0},
                )
            )

        workflow_run.status = "completed"
        workflow_run.completed_at = datetime.now(UTC)
        workflow_run.total_tokens = total_tokens

        provider = workflow_run.provider_used or "unknown"
        rates = COST_RATES.get(provider, {"input": 0, "output": 0})
        cost = (total_tokens["input"] * rates["input"]) + (total_tokens["output"] * rates["output"])
        workflow_run.estimated_cost_usd = {"total": cost, "currency": "USD"}
        run_exec_mode = (
            "deterministic_fallback"
            if fallback_reasons
            else ("live" if "live" in execution_modes.values() else "deterministic")
        )
        workflow_run.execution_time_ms = {
            "total": int((time.time() - start_time_total) * 1000),
            "stages": stage_timings,
            "execution_mode": run_exec_mode,
            "firm_signoffs": signoff_payload,
            **({"fallback_reasons": fallback_reasons} if fallback_reasons else {}),
        }
        workflow_run.summary = (
            f"Generated {len(architecture.services)} services, {len(risks.risks)} risks, "
            f"and {len(delivery.epics)} epics for {project.name}."
        )
        db.commit()
    except Exception as exc:
        workflow_run.status = "failed"
        workflow_run.summary = f"Workflow failed: {exc!s}"
        db.commit()
        raise

    db.refresh(workflow_run)
    return workflow_run
