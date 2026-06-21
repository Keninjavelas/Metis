from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.entities import (
    Organization,
    Project,
    User,
    UserRole,
    WorkflowRun,
)
from app.schemas.api import (
    VersionDiffResponse,
    VersionDiffSummary,
    WorkflowRunRead,
)
from app.services import audit, entitlements
from app.workflows.orchestrator import execute_workflow
from app.worker import run_workflow_task

router = APIRouter(prefix="/workflow-runs", tags=["workflow-runs"])


class WorkflowRunRequest(BaseModel):
    project_id: str
    execution_mode: str | None = None
    label: str | None = None
    stages: list[str] | None = None
    api_key: str | None = None
    provider: str | None = "openai"


def _next_version(db, project_id: str) -> int:
    max_version = db.scalar(
        select(func.coalesce(func.max(WorkflowRun.version), 0)).where(
            WorkflowRun.project_id == project_id
        )
    )
    return int(max_version or 0) + 1


# Note: order matters in FastAPI. The /diff and /by-project/.../versions
# routes must be registered BEFORE the catch-all /{run_id} route.


@router.get("", response_model=list[WorkflowRunRead])
def list_workflow_runs(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List workflow runs for projects owned by the caller's organization."""
    runs = db.scalars(
        select(WorkflowRun)
        .options(selectinload(WorkflowRun.agent_outputs), selectinload(WorkflowRun.artifacts))
        .join(Project, WorkflowRun.project_id == Project.id)
        .where(Project.organization_id == current_user.organization_id)
        .order_by(WorkflowRun.started_at.desc())
    ).all()
    return [WorkflowRunRead.model_validate(run) for run in runs]


@router.get("/stages")
def list_available_stages():
    """List available pipeline stages for composable execution."""
    return {
        "stages": [
            {
                "id": "requirements",
                "name": "Requirements Extraction",
                "description": "Extract functional and non-functional requirements from project brief",
                "category": "analysis",
            },
            {
                "id": "pattern_selection",
                "name": "Architecture Pattern Engine",
                "description": "Select architecture patterns using constraint satisfaction",
                "category": "architecture",
            },
            {
                "id": "architecture",
                "name": "Architecture Design",
                "description": "Generate detailed architecture with services, datastores, and APIs",
                "category": "architecture",
            },
            {
                "id": "review",
                "name": "Architecture Review",
                "description": "Evaluate architecture quality across multiple dimensions",
                "category": "review",
            },
            {
                "id": "alternatives",
                "name": "Alternatives Analysis",
                "description": "Generate and evaluate alternative architecture options",
                "category": "analysis",
            },
            {
                "id": "cost_modeling",
                "name": "Cost Modeling",
                "description": "Estimate cloud costs across providers",
                "category": "planning",
            },
            {
                "id": "threat_modeling",
                "name": "Threat Modeling",
                "description": "Identify security threats using STRIDE methodology",
                "category": "security",
            },
            {
                "id": "adrs",
                "name": "Architecture Decision Records",
                "description": "Document key architectural decisions with trade-offs",
                "category": "documentation",
            },
            {
                "id": "risks",
                "name": "Risk Assessment",
                "description": "Identify and categorize project risks",
                "category": "risk",
            },
            {
                "id": "compliance",
                "name": "Compliance Analysis",
                "description": "Evaluate compliance with regulatory frameworks",
                "category": "compliance",
            },
            {
                "id": "delivery",
                "name": "Delivery Planning",
                "description": "Generate epics, stories, and tasks for implementation",
                "category": "planning",
            },
        ],
        "default_stages": ["requirements", "pattern_selection", "architecture", "adrs"],
        "recommended_presets": {
            "quick": ["requirements", "pattern_selection", "architecture"],
            "standard": ["requirements", "pattern_selection", "architecture", "adrs", "cost_modeling"],
            "comprehensive": [
                "requirements",
                "pattern_selection",
                "architecture",
                "review",
                "alternatives",
                "cost_modeling",
                "threat_modeling",
                "adrs",
                "risks",
                "compliance",
                "delivery",
            ],
            "security_focused": [
                "requirements",
                "pattern_selection",
                "architecture",
                "threat_modeling",
                "compliance",
                "adrs",
            ],
        },
    }


@router.get("/by-project/{project_id}/versions", response_model=list[WorkflowRunRead])
def list_project_versions(
    project_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return all workflow runs for a project, sorted by version."""
    project = db.scalar(
        select(Project).where(
            Project.id == project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    runs = db.scalars(
        select(WorkflowRun)
        .options(selectinload(WorkflowRun.agent_outputs), selectinload(WorkflowRun.artifacts))
        .where(WorkflowRun.project_id == project_id)
        .order_by(WorkflowRun.version.asc())
    ).all()
    return [WorkflowRunRead.model_validate(run) for run in runs]


@router.get("/diff", response_model=VersionDiffResponse)
def diff_versions(
    from_id: str,
    to_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Compute a structured diff between two workflow runs of the same project."""
    runs = db.scalars(
        select(WorkflowRun)
        .options(selectinload(WorkflowRun.agent_outputs))
        .where(WorkflowRun.id.in_([from_id, to_id]))
    ).all()
    valid_ids = set()
    for run in runs:
        project = db.get(Project, run.project_id)
        if project and project.organization_id == current_user.organization_id:
            valid_ids.add(run.id)
    by_id = {r.id: r for r in runs if r.id in valid_ids}
    if from_id not in by_id or to_id not in by_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or both workflow runs not found.",
        )
    a, b = by_id[from_id], by_id[to_id]
    if a.project_id != b.project_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Workflow runs belong to different projects.",
        )

    a_services = {ao.agent_name: ao.json_output for ao in a.agent_outputs}
    b_services = {ao.agent_name: ao.json_output for ao in b.agent_outputs}
    a_arch = a_services.get("architecture") or {}
    b_arch = b_services.get("architecture") or {}
    a_service_names = {s.get("name", "") for s in a_arch.get("services", [])}
    b_service_names = {s.get("name", "") for s in b_arch.get("services", [])}
    a_threats = set((a.threat_model or {}).get("threat_inventory", [])) if isinstance(a.threat_model, dict) else set()
    b_threats = set((b.threat_model or {}).get("threat_inventory", [])) if isinstance(b.threat_model, dict) else set()

    a_scores = {
        "health": a.health_score,
        "security": a.security_score,
        "scalability": a.scalability_score,
        "reliability": a.reliability_score,
        "cost_efficiency": a.cost_efficiency_score,
        "maintainability": a.maintainability_score,
    }
    b_scores = {
        "health": b.health_score,
        "security": b.security_score,
        "scalability": b.scalability_score,
        "reliability": b.reliability_score,
        "cost_efficiency": b.cost_efficiency_score,
        "maintainability": b.maintainability_score,
    }
    score_changes = {
        k: {"from": a_scores.get(k), "to": b_scores.get(k)}
        for k in a_scores
        if a_scores.get(k) != b_scores.get(k)
    }
    cost_change = None
    if a.estimated_monthly_cost is not None and b.estimated_monthly_cost is not None:
        cost_change = float(b.estimated_monthly_cost) - float(a.estimated_monthly_cost)

    diff = VersionDiffSummary(
        added_services=sorted(b_service_names - a_service_names),
        removed_services=sorted(a_service_names - b_service_names),
        score_changes=score_changes,
        cost_change_usd=cost_change,
        threats_added=len(b_threats - a_threats),
        threats_removed=len(a_threats - b_threats),
    )
    return VersionDiffResponse(
        from_version=a.version,
        to_version=b.version,
        from_run_id=a.id,
        to_run_id=b.id,
        diff=diff,
    )


@router.get("/{run_id}", response_model=WorkflowRunRead)
def get_workflow_run(
    run_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    run = db.scalar(
        select(WorkflowRun)
        .options(selectinload(WorkflowRun.agent_outputs), selectinload(WorkflowRun.artifacts))
        .join(Project, WorkflowRun.project_id == Project.id)
        .where(WorkflowRun.id == run_id, Project.organization_id == current_user.organization_id)
    )
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workflow run not found.")
    return WorkflowRunRead.model_validate(run)


@router.post("", response_model=WorkflowRunRead, status_code=status.HTTP_201_CREATED)
async def create_workflow_run(
    payload: WorkflowRunRequest,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role not in {UserRole.ADMIN, UserRole.ARCHITECT}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires admin or architect role.",
        )

    project = db.scalar(
        select(Project).where(
            Project.id == payload.project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    # Enforce per-project run limit
    org = db.get(Organization, current_user.organization_id)
    entitlements.check_workflow_run_limit(db, org, project=project)

    # Pre-create a run with version + label so the orchestrator can update it
    run = WorkflowRun(
        project_id=project.id,
        version=_next_version(db, project.id),
        label=payload.label,
        is_demo=project.is_demo,
        status="queued",
    )
    db.add(run)
    db.flush()
    entitlements.increment_usage(
        db,
        organization_id=org.id,
        metric="workflow_runs",
    )
    audit.record(
        db,
        organization_id=org.id,
        actor=current_user,
        action="workflow_run.started",
        resource_type="workflow_run",
        resource_id=run.id,
        request=request,
        metadata={"version": run.version, "label": run.label, "is_demo": run.is_demo},
    )
    db.commit()
    db.refresh(run)

    mode = payload.execution_mode or settings.workflow_execution_mode
    if mode == "celery":
        run_workflow_task.delay(project.id, run.id)
        return WorkflowRunRead.model_validate(run)

    finished = await execute_workflow(
        db=db, 
        project=project, 
        run_id=run.id, 
        organization_id=org.id, 
        selected_stages=payload.stages,
        api_key=payload.api_key,
        provider_name=payload.provider
    )

    finished.status = finished.status or "completed"
    finished.completed_at = finished.completed_at or datetime.now(UTC)
    audit.record(
        db,
        organization_id=org.id,
        actor=current_user,
        action="workflow_run.completed",
        resource_type="workflow_run",
        resource_id=finished.id,
        request=request,
        metadata={
            "version": finished.version,
            "health_score": finished.health_score,
            "monthly_cost": finished.estimated_monthly_cost,
        },
    )
    db.commit()
    db.refresh(finished)
    return WorkflowRunRead.model_validate(finished)
