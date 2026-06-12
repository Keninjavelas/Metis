import asyncio
import json
import os
import sys
from pathlib import Path
from typing import Any

import httpx
from pydantic import BaseModel

# Add the apps/api directory to sys.path to import app modules
sys.path.append(str(Path(__file__).parent.parent))

from app.db.session import SessionLocal, engine, Base
from app.models.entities import Project, WorkflowRun, AgentOutput
from app.workflows.orchestrator import execute_workflow
from app.core.config import settings

BENCHMARK_CORPUS_PATH = Path(__file__).parent.parent.parent.parent / "docs" / "benchmark_corpus.md"
RUBRICS_PATH = Path(__file__).parent.parent.parent.parent / "docs" / "evaluation_rubrics.md"

def parse_benchmarks():
    content = BENCHMARK_CORPUS_PATH.read_text()
    benchmarks = []
    current_category = ""
    
    for line in content.splitlines():
        if line.startswith("## "):
            current_category = line[3:].strip()
        elif line.strip() and line[0].isdigit() and ". \"" in line:
            text = line.split(". \"", 1)[1].strip().rstrip("\"")
            benchmarks.append({
                "category": current_category,
                "text": text
            })
    return benchmarks

async def run_benchmark(benchmark: dict[str, str], provider_name: str):
    print(f"Running benchmark: {benchmark['text'][:50]}... with {provider_name}")
    
    db = SessionLocal()
    try:
        # 1. Create Project
        project = Project(
            name=f"Benchmark: {benchmark['category']}",
            description=f"Automated benchmark run for {benchmark['category']}",
            source_text=benchmark['text'],
            frameworks=["PCI DSS", "SOC2", "HIPAA", "GDPR"] # Include all common ones
        )
        db.add(project)
        db.commit()
        db.refresh(project)
        
        # 2. Execute Workflow
        run = await execute_workflow(db=db, project=project)
        
        # 3. Collect Results
        outputs = db.query(AgentOutput).filter(AgentOutput.workflow_run_id == run.id).all()
        result = {
            "benchmark": benchmark,
            "run_id": run.id,
            "status": run.status,
            "provider": run.provider_used,
            "total_tokens": run.total_tokens,
            "execution_time_ms": run.execution_time_ms,
            "outputs": {o.agent_name: o.json_output for o in outputs}
        }
        return result
    finally:
        db.close()

from app.services.llm import generate_or_fallback, OpenAIProvider, GeminiProvider

class EvaluationScore(BaseModel):
    score: int
    reasoning: str

class EvaluationResult(BaseModel):
    requirements_score: EvaluationScore
    architecture_score: EvaluationScore
    risks_score: EvaluationScore
    compliance_score: EvaluationScore
    delivery_score: EvaluationScore
    total_score: int

async def score_output(db, result: dict[str, Any]) -> EvaluationResult:
    print(f"Scoring results for run {result['run_id']}...")
    
    rubrics = RUBRICS_PATH.read_text()
    
    # Use a judge prompt that strictly follows the rubric
    scores = {}
    total = 0
    
    stages = [
        ("requirements", "Requirement Extraction Scorecard"),
        ("architecture", "Architecture Agent Scorecard"),
        ("risks", "Risk Agent Scorecard"),
        ("compliance", "Compliance Agent Scorecard"),
        ("delivery", "Delivery Agent (Sprint Planning) Scorecard"),
    ]
    
    for stage_id, rubric_title in stages:
        prompt = (
            f"Judge the following solution engineering output for the '{stage_id}' stage.\n\n"
            f"EVALUATION RUBRIC:\n{rubrics}\n\n"
            f"Focus on the '{rubric_title}' section. Total points possible is 50.\n\n"
            f"PROJECT BRIEF:\n{result['benchmark']['text']}\n\n"
            f"OUTPUT TO JUDGE:\n{json.dumps(result['outputs'].get(stage_id), indent=2)}\n\n"
            f"Return your evaluation as JSON with 'score' (0-50) and 'reasoning' (text)."
        )
        
        class JudgeResponse(BaseModel):
            score: int
            reasoning: str

        try:
            score_res, _ = await generate_or_fallback(
                db=db,
                task_name="evaluation",
                brief=prompt,
                response_model=JudgeResponse
            )
            scores[f"{stage_id}_score"] = EvaluationScore(score=score_res.score, reasoning=score_res.reasoning)
            total += score_res.score
        except Exception as e:
            print(f"Failed to score {stage_id}: {e}")
            scores[f"{stage_id}_score"] = EvaluationScore(score=0, reasoning=f"Scoring failed: {str(e)}")
        
    return EvaluationResult(**scores, total_score=total)

async def main():
    benchmarks = parse_benchmarks()
    print(f"Found {len(benchmarks)} benchmarks.")
    
    db = SessionLocal()
    try:
        results = []
        # Run first 2 benchmarks as a test
        for b in benchmarks[:2]:
            res = await run_benchmark(b, "active")
            eval_res = await score_output(db, res)
            res["evaluation"] = eval_res.model_dump()
            results.append(res)
            
        output_path = Path("benchmark_results.json")
        output_path.write_text(json.dumps(results, indent=2))
        print(f"Results saved to {output_path}")
    finally:
        db.close()

if __name__ == "__main__":
    # Ensure tables exist
    Base.metadata.create_all(bind=engine)
    asyncio.run(main())
