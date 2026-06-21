import asyncio
import json
from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.entities import Project, WorkflowRun
from app.workflows.orchestrator import execute_workflow

router = APIRouter(prefix="/stream", tags=["Streaming"])

@router.get("/run/{run_id}")
async def stream_pipeline_run(
    run_id: str,
    request: Request,
    db: Session = Depends(get_db)
):
    """
    Streams the pipeline execution in real-time via Server-Sent Events.
    Connects to the real `execute_workflow` engine.
    """
    run = db.get(WorkflowRun, run_id)
    if not run:
        return {"error": "Run not found"}
        
    project = db.get(Project, run.project_id)
    if not project:
        return {"error": "Project not found"}
        
    org_id = project.organization_id
    stream_queue = asyncio.Queue()

    async def run_pipeline():
        try:
            await stream_queue.put({"type": "thinking", "content": "🔌 Connection established. Booting Metis AI Core..."})
            await asyncio.sleep(0.5)
            await stream_queue.put({"type": "thinking", "content": f"📋 Loading context for project: {project.name}"})
            
            # The real orchestrator execution
            await execute_workflow(
                db=db,
                project=project,
                run_id=run.id,
                organization_id=org_id,
                stream_queue=stream_queue
            )
            
            await stream_queue.put({"type": "complete", "content": "🎉 Pipeline execution finished successfully!"})
        except Exception as e:
            await stream_queue.put({"type": "error", "content": f"💥 Pipeline crashed: {str(e)}"})

    # Launch the workflow in the background
    asyncio.create_task(run_pipeline())

    async def event_generator():
        while True:
            # Check if the client disconnected to avoid ghost tasks
            if await request.is_disconnected():
                break
                
            event = await stream_queue.get()
            yield f"data: {json.dumps(event)}\n\n"
            
            if event["type"] in ["complete", "error"]:
                break

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",  # Disable nginx buffering if any
        }
    )
