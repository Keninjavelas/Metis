import asyncio
import json

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.entities import Project, WorkflowRun
from app.services.streaming_orchestrator import summarize_stage
from app.workflows.orchestrator import execute_workflow

router = APIRouter(prefix="/stream", tags=["stream"])


async def _replay_completed_run(stream_queue: asyncio.Queue, run: WorkflowRun, hackathon_mode: bool) -> None:
    outputs = sorted(run.agent_outputs, key=lambda output: output.created_at)
    if hackathon_mode:
        for output in outputs:
            await stream_queue.put(
                {
                    "type": "stage_summary",
                    "stage": output.agent_name,
                    "summary": summarize_stage(output.agent_name, output.json_output),
                }
            )
    else:
        for output in outputs:
            await stream_queue.put({"type": "stage", "content": f"Replaying: {output.agent_name.upper()}"})
            await stream_queue.put({"type": "result", "content": f"Loaded saved output for {output.agent_name}."})
    await stream_queue.put({"type": "complete", "content": "Replay complete."})


@router.get("/run/{run_id}")
async def stream_pipeline_run(
    run_id: str,
    request: Request,
    hackathon_mode: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    run = db.get(WorkflowRun, run_id)
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Run not found.")

    project = db.get(Project, run.project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    stream_queue: asyncio.Queue = asyncio.Queue()

    async def run_pipeline() -> None:
        try:
            await stream_queue.put({"type": "thinking", "content": f"Loading run for {project.name}..."})
            if run.status == "completed" and run.agent_outputs:
                await _replay_completed_run(stream_queue, run, hackathon_mode)
                return

            await execute_workflow(
                db=db,
                project=project,
                run_id=run.id,
                organization_id=project.organization_id,
                stream_queue=stream_queue,
                hackathon_mode=hackathon_mode,
            )
            await stream_queue.put({"type": "complete", "content": "Pipeline execution finished successfully."})
        except Exception as exc:
            await stream_queue.put({"type": "error", "content": f"Pipeline crashed: {str(exc)}"})

    asyncio.create_task(run_pipeline())

    async def event_generator():
        while True:
            if await request.is_disconnected():
                break
            event = await stream_queue.get()
            yield f"data: {json.dumps(event)}\n\n"
            if event["type"] in {"complete", "error"}:
                break

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
