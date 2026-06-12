from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.db.session import get_db
from app.models.entities import Project, WorkflowRun, UserRole
from app.schemas.api import WorkflowRunRead
from app.workflows.orchestrator import execute_workflow
from app.worker import run_workflow_task
from app.api.routes.organizations import require_role

router = APIRouter(prefix="/workflow-runs", tags=["workflow-runs"])


class WorkflowRunRequest(BaseModel):
    project_id: str
    execution_mode: str | None = None


@router.get("", response_model=list[WorkflowRunRead])
def list_workflow_runs(db=Depends(get_db)) -> list[WorkflowRunRead]:
    runs = db.scalars(
        select(WorkflowRun)
        .options(selectinload(WorkflowRun.agent_outputs), selectinload(WorkflowRun.artifacts))
        .order_by(WorkflowRun.started_at.desc())
    ).all()
    return [WorkflowRunRead.model_validate(run) for run in runs]


@router.get("/{run_id}", response_model=WorkflowRunRead)
def get_workflow_run(run_id: str, db=Depends(get_db)) -> WorkflowRunRead:
    run = db.scalar(
        select(WorkflowRun)
        .options(selectinload(WorkflowRun.agent_outputs), selectinload(WorkflowRun.artifacts))
        .where(WorkflowRun.id == run_id)
    )
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workflow run not found.")
    return WorkflowRunRead.model_validate(run)


@router.post("", response_model=WorkflowRunRead, status_code=status.HTTP_201_CREATED)
async def create_workflow_run(
    payload: WorkflowRunRequest, 
    db=Depends(get_db),
    current_user=Depends(require_role([UserRole.ADMIN, UserRole.ARCHITECT]))
) -> WorkflowRunRead:
    project = db.scalar(select(Project).where(Project.id == payload.project_id))
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    mode = payload.execution_mode or settings.workflow_execution_mode
    if mode == "celery":
        run = WorkflowRun(project_id=project.id, status="queued")
        db.add(run)
        db.commit()
        db.refresh(run)
        run_workflow_task.delay(project.id, run.id)
        return WorkflowRunRead.model_validate(run)

    run = await execute_workflow(db=db, project=project)
    return WorkflowRunRead.model_validate(run)
