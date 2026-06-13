from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import Artifact, Project, User, UserRole, WorkflowRun
from app.schemas.api import ArtifactRead
from app.services import audit, entitlements

router = APIRouter(prefix="/artifacts", tags=["artifacts"])


@router.get("", response_model=list[ArtifactRead])
def list_artifacts(
    workflow_run_id: str | None = None,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List artifacts owned by the caller's organization, optionally filtered
    by workflow run."""
    stmt = (
        select(Artifact)
        .join(WorkflowRun, Artifact.workflow_run_id == WorkflowRun.id)
        .join(Project, WorkflowRun.project_id == Project.id)
        .where(Project.organization_id == current_user.organization_id)
    )
    if workflow_run_id:
        stmt = stmt.where(Artifact.workflow_run_id == workflow_run_id)
    stmt = stmt.order_by(Artifact.created_at.desc())
    rows = db.scalars(stmt).all()
    return [ArtifactRead.model_validate(row) for row in rows]


@router.get("/{artifact_id}/download")
def download_artifact(
    artifact_id: str,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    artifact = db.scalar(
        select(Artifact)
        .join(WorkflowRun, Artifact.workflow_run_id == WorkflowRun.id)
        .join(Project, WorkflowRun.project_id == Project.id)
        .where(Artifact.id == artifact_id, Project.organization_id == current_user.organization_id)
    )
    if not artifact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Artifact not found.")

    file_path = Path(artifact.file_path)
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Artifact file missing.")

    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="artifact.downloaded",
        resource_type="artifact",
        resource_id=artifact.id,
        request=request,
    )
    db.commit()

    return FileResponse(
        path=file_path,
        media_type=artifact.content_type,
        filename=artifact.file_name,
    )
