from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from fastapi import APIRouter, Depends

from app.db.session import get_db
from app.models.entities import Artifact, Project, WorkflowRun
from app.schemas.api import DashboardSummary, ProjectRead

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("", response_model=DashboardSummary)
def get_dashboard(db=Depends(get_db)) -> DashboardSummary:
    projects = db.scalars(
        select(Project).options(selectinload(Project.workflow_runs)).order_by(Project.created_at.desc())
    ).all()
    return DashboardSummary(
        total_projects=db.scalar(select(func.count(Project.id))) or 0,
        total_runs=db.scalar(select(func.count(WorkflowRun.id))) or 0,
        total_artifacts=db.scalar(select(func.count(Artifact.id))) or 0,
        recent_projects=[ProjectRead.model_validate(project) for project in projects[:6]],
    )
