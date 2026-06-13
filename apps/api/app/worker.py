import asyncio

from celery import Celery

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.entities import Project
from app.workflows.orchestrator import execute_workflow

celery_app = Celery("metis", broker=settings.redis_url, backend=settings.redis_url)


@celery_app.task(name="metis.run_workflow")
def run_workflow_task(project_id: str, run_id: str) -> None:
    db = SessionLocal()
    try:
        project = db.get(Project, project_id)
        if not project:
            return
        asyncio.run(
            execute_workflow(
                db=db,
                project=project,
                run_id=run_id,
                organization_id=project.organization_id,
            )
        )
    finally:
        db.close()
