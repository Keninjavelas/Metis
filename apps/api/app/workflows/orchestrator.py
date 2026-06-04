from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.entities import AgentOutput, Project, WorkflowRun
from app.schemas.domain import ArchitectureOutput, ComplianceOutput, DeliveryPlanOutput, RequirementsExtraction, RiskOutput
from app.services.artifacts import ArtifactService, build_payload
from app.services.llm import generate_or_fallback


async def execute_workflow(*, db: Session, project: Project, run_id: str | None = None) -> WorkflowRun:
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
        workflow_run = WorkflowRun(project_id=project.id, status="running")
        db.add(workflow_run)
    db.commit()
    db.refresh(workflow_run)

    requirements = await generate_or_fallback(
        task_name="requirements",
        brief=project.source_text,
        response_model=RequirementsExtraction,
    )
    architecture = await generate_or_fallback(
        task_name="architecture",
        brief=project.source_text,
        response_model=ArchitectureOutput,
        context={"requirements": requirements.model_dump()},
    )
    risks = await generate_or_fallback(
        task_name="risks",
        brief=project.source_text,
        response_model=RiskOutput,
    )
    compliance = await generate_or_fallback(
        task_name="compliance",
        brief=project.source_text,
        response_model=ComplianceOutput,
        context={"risks": risks.model_dump()},
    )
    delivery = await generate_or_fallback(
        task_name="delivery",
        brief=project.source_text,
        response_model=DeliveryPlanOutput,
        context={"architecture": architecture.model_dump()},
    )

    stage_outputs = {
        "requirements": requirements,
        "architecture": architecture,
        "risks": risks,
        "compliance": compliance,
        "delivery": delivery,
    }

    for stage_name, stage_value in stage_outputs.items():
        db.add(
            AgentOutput(
                workflow_run_id=workflow_run.id,
                agent_name=stage_name,
                json_output=stage_value.model_dump(),
            )
        )

    payload = build_payload(requirements, architecture, risks, compliance, delivery)
    artifact_service = ArtifactService(db)
    artifact_service.generate_all(
        workflow_run=workflow_run,
        project_name=project.name,
        payload=payload,
    )

    workflow_run.status = "completed"
    workflow_run.completed_at = datetime.now(UTC)
    workflow_run.summary = (
        f"Generated {len(architecture.services)} services, {len(risks.risks)} risks, "
        f"and {len(delivery.epics)} epics for {project.name}."
    )
    db.commit()
    db.refresh(workflow_run)
    return workflow_run
