from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy import select

from app.db.session import get_db
from app.models.entities import Artifact

router = APIRouter(prefix="/artifacts", tags=["artifacts"])


@router.get("/{artifact_id}/download")
def download_artifact(artifact_id: str, db=Depends(get_db)) -> FileResponse:
    artifact = db.scalar(select(Artifact).where(Artifact.id == artifact_id))
    if not artifact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Artifact not found.")

    file_path = Path(artifact.file_path)
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Artifact file missing.")

    return FileResponse(
        path=file_path,
        media_type=artifact.content_type,
        filename=artifact.file_name,
    )
