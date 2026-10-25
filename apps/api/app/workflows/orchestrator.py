import asyncio
import json
import time
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.entities import AgentOutput, Project, WorkflowRun
from app.schemas.domain import (
    ADROutput,
    AlternativesOutput,
    ArchitectureOutput,
    ArchitectureReviewOutput,
    ComplianceOutput,
    CostModelingOutput,
    DeliveryPlanOutput,
    PatternSelectionOutput,
    RequirementsExtraction,
    RiskOutput,
    ThreatModelOutput,
)
from app.services.artifacts import ArtifactService, build_payload
from app.services.llm import generate_or_fallback
from app.services.monte_carlo_cost import MonteCarloCostSimulator
from app.services.network_simulator import NetworkTopologySimulator
from app.services.streaming_orchestrator import summarize_stage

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

    stages = [
        ("requirements", RequirementsExtraction, lambda ctx: {}),
        ("pattern_selection", PatternSelectionOutput, lambda ctx: {"requirements": ctx["requirements"].model_dump()}),
        (
            "architecture",
            ArchitectureOutput,
            lambda ctx: {
                "requirements": ctx["requirements"].model_dump(),
                "patterns": ctx["pattern_selection"].model_dump(),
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
            },
        ),
        (
            "threat_modeling",
            ThreatModelOutput,
            lambda ctx: {
                "architecture": ctx["architecture"].model_dump(),
                "risks": ctx["risks"].model_dump() if "risks" in ctx else {},
                "patterns": ctx["pattern_selection"].model_dump(),
            },
        ),
        (
            "adrs",
            ADROutput,
            lambda ctx: {
                "architecture": ctx["architecture"].model_dump(),
                "alternatives": ctx["alternatives"].model_dump() if "alternatives" in ctx else {},
                "patterns": ctx["pattern_selection"].model_dump(),
            },
        ),
        ("risks", RiskOutput, lambda ctx: {"patterns": ctx["pattern_selection"].model_dump()}),
        (
            "compliance",
            ComplianceOutput,
            lambda ctx: {
                "risks": ctx["risks"].model_dump(),
                "patterns": ctx["pattern_selection"].model_dump(),
            },
        ),
        (
            "delivery",
            DeliveryPlanOutput,
            lambda ctx: {
                "architecture": ctx["architecture"].model_dump(),
                "patterns": ctx["pattern_selection"].model_dump(),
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
    existing_outputs = {output.agent_name: output for output in workflow_run.agent_outputs}

    try:
        for stage_name, response_model, context_fn in stages:
            if stage_name in existing_outputs:
                stage_outputs[stage_name] = response_model.model_validate(existing_outputs[stage_name].json_output)
                continue

            stage_start = time.time()

            if stream_queue and not hackathon_mode:
                if stage_name == "architecture":
                    from app.services.llm import stream_completion
                    from app.services.personas import AGENT_PERSONAS

                    await stream_queue.put({"type": "stage", "content": "[DEBATE ROUND] Assembling the virtual boardroom..."})
                    await asyncio.sleep(0.5)

                    debate_responses: dict[str, str] = {}
                    for agent_key, persona in AGENT_PERSONAS.items():
                        await stream_queue.put({"type": "thought", "content": f"{persona['name']} is speaking..."})
                        prompt = (
                            f"Project Brief: {project.source_text}\n"
                            f"Context: {json.dumps(context_fn(stage_outputs))}\n"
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
                        ):
                            full_response += token
                            await stream_queue.put({"type": "token", "content": f"[{persona['name']}] {token}"})

                        debate_responses[agent_key] = full_response
                        await stream_queue.put({"type": "token", "content": "\n\n"})
                        await asyncio.sleep(0.2)

                    await stream_queue.put({"type": "thought", "content": "Chairperson is synthesizing the debate..."})
                    synthesis_prompt = (
                        "You are a neutral Chairperson.\n"
                        f"The Architect said: {debate_responses.get('architect', '')}\n"
                        f"The Security Officer said: {debate_responses.get('security', '')}\n"
                        f"The FinOps Analyst said: {debate_responses.get('finops', '')}\n"
                        "Synthesize a final compromise architecture."
                    )
                    async for token in stream_completion(
                        db=db,
                        prompt=synthesis_prompt,
                        system="Provide a concise summary of the compromise.",
                        is_demo=project.is_demo,
                        organization_id=organization_id,
                        api_key=api_key,
                        provider_name=provider_name,
                    ):
                        await stream_queue.put({"type": "token", "content": f"[Chairperson] {token}"})
                    await stream_queue.put({"type": "thought", "content": "Formalizing the architecture output..."})
                else:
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

            if stage_name == "architecture" and stream_queue and not hackathon_mode:
                svc_list = getattr(result, "services", [])
                net_sim = NetworkTopologySimulator.simulate_topology(svc_list)
                await stream_queue.put(
                    {
                        "type": "thought",
                        "content": (
                            "Network topology simulation: "
                            f"P99 latency {net_sim['estimated_p99_latency_ms']}ms "
                            f"(SLA passed: {net_sim['latency_sla_passed']})"
                        ),
                    }
                )

            if stage_name == "cost_modeling" and stream_queue and not hackathon_mode:
                mc_sim = MonteCarloCostSimulator.run_simulation(150.0, num_simulations=10000)
                await stream_queue.put(
                    {
                        "type": "thought",
                        "content": (
                            "Monte Carlo 10k cost sim: "
                            f"P50=${mc_sim['p50_estimated_usd']} "
                            f"P90=${mc_sim['p90_worst_case_usd']} "
                            f"P99=${mc_sim['p99_spike_case_usd']}"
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
                workflow_run.cost_breakdown = {estimate.provider: estimate.model_dump() for estimate in cost_model.estimates}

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

        if not workflow_run.artifacts:
            payload = build_payload(requirements, architecture, risks, compliance, delivery)
            artifact_service = ArtifactService(db)
            artifact_start = time.time()
            artifact_service.generate_all(
                workflow_run=workflow_run,
                project_name=project.name,
                payload=payload,
            )
            stage_timings["artifacts"] = int((time.time() - artifact_start) * 1000)

        workflow_run.status = "completed"
        workflow_run.completed_at = datetime.now(UTC)
        workflow_run.total_tokens = total_tokens

        provider = workflow_run.provider_used or "unknown"
        rates = COST_RATES.get(provider, {"input": 0, "output": 0})
        cost = (total_tokens["input"] * rates["input"]) + (total_tokens["output"] * rates["output"])
        workflow_run.estimated_cost_usd = {"total": cost, "currency": "USD"}
        workflow_run.execution_time_ms = {
            "total": int((time.time() - start_time_total) * 1000),
            "stages": stage_timings,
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
