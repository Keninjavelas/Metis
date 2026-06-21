import json
from fastapi import APIRouter, Request, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.services.universal_deploy import UniversalDeployService

router = APIRouter(prefix="/deploy", tags=["Deployment"])

@router.post("/")
async def deploy_project(request: Request, db: Session = Depends(get_db)):
    body = await request.json()
    project_id = body.get("project_id")
    target_cloud = body.get("target_cloud", "aws")
    credentials = body.get("credentials", {})

    deploy_service = UniversalDeployService()

    async def event_generator():
        yield f"data: {json.dumps({'message': f'🌍 Preparing deployment to {target_cloud.upper()}...'})}\n\n"
        
        try:
            # We iterate over the deploy service generator and stream the lines directly
            async for log_msg in deploy_service.deploy(project_id, target_cloud, db, credentials):
                yield f"data: {log_msg}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'message': f'❌ Deployment error: {str(e)}'})}\n\n"

    return StreamingResponse(
        event_generator(), 
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )
