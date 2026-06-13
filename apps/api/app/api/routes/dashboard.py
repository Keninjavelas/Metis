from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import Artifact, Project, User, WorkflowRun
from app.schemas.api import DashboardSummary, ProjectRead

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("", response_model=DashboardSummary)
def get_dashboard(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Dashboard data scoped to the caller's organization."""
    org_id = current_user.organization_id
    projects = db.scalars(
        select(Project)
        .options(selectinload(Project.workflow_runs))
        .where(Project.organization_id == org_id)
        .order_by(Project.created_at.desc())
    ).all()
    return DashboardSummary(
        total_projects=db.scalar(
            select(func.count(Project.id)).where(Project.organization_id == org_id)
        ) or 0,
        total_runs=db.scalar(
            select(func.count(WorkflowRun.id))
            .join(Project, WorkflowRun.project_id == Project.id)
            .where(Project.organization_id == org_id)
        ) or 0,
        total_artifacts=db.scalar(
            select(func.count(Artifact.id))
            .join(WorkflowRun, Artifact.workflow_run_id == WorkflowRun.id)
            .join(Project, WorkflowRun.project_id == Project.id)
            .where(Project.organization_id == org_id)
        ) or 0,
        recent_projects=[ProjectRead.model_validate(project) for project in projects[:6]],
    )
