import json

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import Project, User
from app.services.universal_deploy import UniversalDeployService

router = APIRouter(prefix="/deploy", tags=["Deployment"])


class DeployRequest(BaseModel):
    project_id: str
    target_cloud: str = "aws"
    credentials: dict = Field(default_factory=dict)


@router.post("/")
async def deploy_project(
    payload: DeployRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project_id = payload.project_id
    target_cloud = payload.target_cloud
    credentials = payload.credentials

    project = db.scalar(
        select(Project).where(
            Project.id == project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")

    deploy_service = UniversalDeployService()

    async def event_generator():
        yield f"data: {json.dumps({'message': f'🌍 Preparing deployment to {target_cloud.upper()}...'})}\n\n"
        
        try:
            # We iterate over the deploy service generator and stream the lines directly
            async for log_msg in deploy_service.deploy(project_id, target_cloud, db, credentials):
                yield f"data: {log_msg}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'message': f'❌ Deployment error: {e!s}'})}\n\n"

    return StreamingResponse(
        event_generator(), 
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )
