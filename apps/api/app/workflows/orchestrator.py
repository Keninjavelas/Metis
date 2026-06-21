import asyncio
import time
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.entities import AgentOutput, Project, WorkflowRun
from app.schemas.domain import (
    ArchitectureOutput, 
    ComplianceOutput, 
    DeliveryPlanOutput, 
    RequirementsExtraction, 
    RiskOutput,
    ArchitectureReviewOutput,
    AlternativesOutput,
    CostModelingOutput,
    ThreatModelOutput,
    ADROutput,
    PatternSelectionOutput
)
from app.services.artifacts import ArtifactService, build_payload
from app.services.llm import generate_or_fallback

PROMPT_VERSION = "1.0.0"
PATTERN_LIBRARY_VERSION = "1.0.0"
WORKFLOW_VERSION = "1.0.0"

COST_RATES = {
    "openai": {"input": 0.15 / 1_000_000, "output": 0.60 / 1_000_000},
    "gemini": {"input": 0.075 / 1_000_000, "output": 0.30 / 1_000_000},
    "anthropic": {"input": 3.00 / 1_000_000, "output": 15.00 / 1_000_000},
}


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
        workflow_run = WorkflowRun(
            project_id=project.id,
            status="running",
            version=1,
        )
        db.add(workflow_run)
    
    workflow_run.prompt_version = PROMPT_VERSION
    workflow_run.pattern_library_version = PATTERN_LIBRARY_VERSION
    workflow_run.workflow_version = WORKFLOW_VERSION
    
    db.commit()
    db.refresh(workflow_run)

    stages = [
        ("requirements", RequirementsExtraction, lambda ctx: {}),
        ("pattern_selection", PatternSelectionOutput, lambda ctx: {"requirements": ctx["requirements"].model_dump()}),
        ("architecture", ArchitectureOutput, lambda ctx: {"requirements": ctx["requirements"].model_dump(), "patterns": ctx["pattern_selection"].model_dump()}),
        ("review", ArchitectureReviewOutput, lambda ctx: {"architecture": ctx["architecture"].model_dump(), "patterns": ctx["pattern_selection"].model_dump()}),
        ("alternatives", AlternativesOutput, lambda ctx: {"architecture": ctx["architecture"].model_dump(), "patterns": ctx["pattern_selection"].model_dump()}),
        ("cost_modeling", CostModelingOutput, lambda ctx: {"architecture": ctx["architecture"].model_dump(), "patterns": ctx["pattern_selection"].model_dump()}),
        ("threat_modeling", ThreatModelOutput, lambda ctx: {"architecture": ctx["architecture"].model_dump(), "risks": ctx["risks"].model_dump() if "risks" in ctx else {}, "patterns": ctx["pattern_selection"].model_dump()}),
        ("adrs", ADROutput, lambda ctx: {"architecture": ctx["architecture"].model_dump(), "alternatives": ctx["alternatives"].model_dump() if "alternatives" in ctx else {}, "patterns": ctx["pattern_selection"].model_dump()}),
        ("risks", RiskOutput, lambda ctx: {"patterns": ctx["pattern_selection"].model_dump()}),
        ("compliance", ComplianceOutput, lambda ctx: {"risks": ctx["risks"].model_dump(), "patterns": ctx["pattern_selection"].model_dump()}),
        ("delivery", DeliveryPlanOutput, lambda ctx: {"architecture": ctx["architecture"].model_dump(), "patterns": ctx["pattern_selection"].model_dump()}),
    ]

    # Filter stages if specific stages are selected (composable pipeline)
    if selected_stages:
        # Validate selected stages
        valid_stage_names = {stage[0] for stage in stages}
        invalid_stages = set(selected_stages) - valid_stage_names
        if invalid_stages:
            raise ValueError(f"Invalid stages selected: {invalid_stages}. Valid stages: {valid_stage_names}")
        
        # Filter to only selected stages, preserving order
        stages = [stage for stage in stages if stage[0] in selected_stages]

    stage_outputs = {}
    total_tokens = {"input": 0, "output": 0}
    stage_timings = {}

    # Load existing outputs if resuming
    existing_outputs = {o.agent_name: o for o in workflow_run.agent_outputs}
    
    try:
        for stage_name, response_model, context_fn in stages:
            if stage_name in existing_outputs:
                # Skip already completed stages
                stage_outputs[stage_name] = response_model.model_validate(existing_outputs[stage_name].json_output)
                continue

            stage_start = time.time()
            
            if stream_queue:
                if stage_name == "architecture":
                    from app.services.personas import AGENT_PERSONAS
                    from app.services.llm import stream_completion

                    await stream_queue.put({"type": "stage", "content": "🎭 [DEBATE ROUND] Assembling the Virtual Boardroom..."})
                    await asyncio.sleep(0.5)

                    debate_responses = {}
                    for agent_key, persona in AGENT_PERSONAS.items():
                        await stream_queue.put({"type": "thought", "content": f"📢 {persona['name']} is speaking..."})
                        
                        prompt = f"Project Brief: {project.source_text}\nContext: {json.dumps(context_fn(stage_outputs))}\nAs {persona['name']}, give your architectural recommendation based on this context. Be passionate and concise!"
                        full_response = ""
                        
                        async for token in stream_completion(
                            db=db,
                            prompt=prompt, 
                            system=persona["system_prompt"],
                            is_demo=project.is_demo,
                            organization_id=organization_id,
                            api_key=api_key,
                            provider_name=provider_name
                        ):
                            full_response += token
                            await stream_queue.put({"type": "token", "content": f"[{persona['name']}] {token}"}) 
                        
                        debate_responses[agent_key] = full_response
                        await stream_queue.put({"type": "token", "content": "\n\n"})
                        await asyncio.sleep(0.3)

                    await stream_queue.put({"type": "thought", "content": "⚖️ The Chairperson is deliberating..."})
                    
                    synthesis_prompt = f"""
                    You are a neutral, wise Chairperson. 
                    The Architect said: {debate_responses.get('architect', '')}
                    The Security Officer said: {debate_responses.get('security', '')}
                    The FinOps Analyst said: {debate_responses.get('finops', '')}
                    
                    Synthesize a final compromise architecture. Provide reasoning.
                    """
                    
                    async for token in stream_completion(
                        db=db,
                        prompt=synthesis_prompt,
                        system="You are the Chairperson. Provide a concise summary of the compromise.",
                        is_demo=project.is_demo,
                        organization_id=organization_id,
                        api_key=api_key,
                        provider_name=provider_name
                    ):
                        await stream_queue.put({"type": "token", "content": f"[⚖️ Chairperson] {token}"})
                    
                    await stream_queue.put({"type": "token", "content": "\n\n"})
                    await stream_queue.put({"type": "thought", "content": "⚙️ Formalizing JSON architecture output based on the debate synthesis..."})
                else:
                    await stream_queue.put({"type": "stage", "content": f"🔥 Starting: {stage_name.upper()}"})
                    thoughts = [
                        f"🤔 Analyzing context for '{stage_name}'...",
                        f"🧠 Retrieving best practices for {stage_name}...",
                        f"⚙️ Constructing solution for {stage_name}..."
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
                stream_queue=stream_queue,
            )
            
            if stream_queue:
                await stream_queue.put({"type": "stage", "content": f"✅ Completed: {stage_name.upper()}"})
            
            stage_end = time.time()
            duration_ms = int((stage_end - stage_start) * 1000)
            stage_timings[stage_name] = duration_ms
            
            tokens = metadata.get("token_count", {"input": 0, "output": 0})
            total_tokens["input"] += tokens.get("input", 0)
            total_tokens["output"] += tokens.get("output", 0)
            
            if not workflow_run.provider_used:
                workflow_run.provider_used = metadata.get("provider_name")

            db.add(
                AgentOutput(
                    workflow_run_id=workflow_run.id,
                    agent_name=stage_name,
                    json_output=result.model_dump(),
                    execution_time_ms={"total": duration_ms},
                    token_count=tokens,
                )
            )
            stage_outputs[stage_name] = result
            db.commit() # Commit after each stage to support resumption

        # Update WorkflowRun with specific results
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
                workflow_run.cost_breakdown = {e.provider: e.model_dump() for e in cost_model.estimates}
        
        if "threat_modeling" in stage_outputs:
            workflow_run.threat_model = stage_outputs["threat_modeling"].model_dump()
        
        if "adrs" in stage_outputs:
            # Note: adrs is a list in entities.py but ADROutput is a single record. 
            # We might want to wrap this in a list or update ADROutput to be a list.
            # For now, we'll store it as a list with one item or adjust.
            workflow_run.adrs = [stage_outputs["adrs"].model_dump()]
            
        if "alternatives" in stage_outputs:
            workflow_run.alternatives = stage_outputs["alternatives"].model_dump().get("options", [])

        requirements = stage_outputs["requirements"]
        architecture = stage_outputs["architecture"]
        risks = stage_outputs["risks"]
        compliance = stage_outputs["compliance"]
        delivery = stage_outputs["delivery"]

        payload = build_payload(requirements, architecture, risks, compliance, delivery)
        artifact_service = ArtifactService(db)
        
        artifact_start = time.time()
        artifact_service.generate_all(
            workflow_run=workflow_run,
            project_name=project.name,
            payload=payload,
        )
        artifact_end = time.time()
        stage_timings["artifacts"] = int((artifact_end - artifact_start) * 1000)

        workflow_run.status = "completed"
        workflow_run.completed_at = datetime.now(UTC)
        workflow_run.total_tokens = total_tokens
        
        # Calculate estimated cost
        provider = workflow_run.provider_used or "unknown"
        rates = COST_RATES.get(provider, {"input": 0, "output": 0})
        cost = (total_tokens["input"] * rates["input"]) + (total_tokens["output"] * rates["output"])
        workflow_run.estimated_cost_usd = {"total": cost, "currency": "USD"}
        
        end_time_total = time.time()
        workflow_run.execution_time_ms = {
            "total": int((end_time_total - start_time_total) * 1000),
            "stages": stage_timings
        }
        
        workflow_run.summary = (
            f"Generated {len(architecture.services)} services, {len(risks.risks)} risks, "
            f"and {len(delivery.epics)} epics for {project.name}."
        )
        db.commit()
    except Exception as e:
        workflow_run.status = "failed"
        workflow_run.summary = f"Workflow failed: {str(e)}"
        db.commit()
        raise e
    
    db.refresh(workflow_run)
    return workflow_run
