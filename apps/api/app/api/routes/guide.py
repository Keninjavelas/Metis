from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import Project, User, WorkflowRun
from app.schemas.domain import GuideResponse
from app.services.llm import generate_or_fallback

router = APIRouter(prefix="/projects/{project_id}/guide", tags=["guide"])


class ContextualGuideRequest(BaseModel):
    topic: str = Field(min_length=1)
    prompt: str = Field(min_length=1)
    run_id: str | None = None


class ProjectGuideRequest(BaseModel):
    question: str = Field(min_length=1)
    run_id: str | None = None


def _build_project_context(project: Project, workflow_run: WorkflowRun | None) -> dict:
    outputs = {}
    if workflow_run:
        outputs = {output.agent_name: output.json_output for output in workflow_run.agent_outputs}

    return {
        "project": {
            "id": project.id,
            "name": project.name,
            "description": project.description,
            "frameworks": project.frameworks,
            "source_text": project.source_text,
        },
        "run": {
            "id": workflow_run.id if workflow_run else None,
            "version": workflow_run.version if workflow_run else None,
            "status": workflow_run.status if workflow_run else "not_started",
            "summary": workflow_run.summary if workflow_run else None,
        },
        "scores": {
            "health": workflow_run.health_score if workflow_run else None,
            "security": workflow_run.security_score if workflow_run else None,
            "scalability": workflow_run.scalability_score if workflow_run else None,
            "reliability": workflow_run.reliability_score if workflow_run else None,
            "cost_efficiency": workflow_run.cost_efficiency_score if workflow_run else None,
            "maintainability": workflow_run.maintainability_score if workflow_run else None,
        },
        "frameworks": project.frameworks,
        "requirements": outputs.get("requirements", {}),
        "architecture": outputs.get("architecture", {}),
        "review": outputs.get("review", {}),
        "alternatives": workflow_run.alternatives if workflow_run and workflow_run.alternatives else outputs.get("alternatives", {}).get("options", []),
        "cost_modeling": outputs.get("cost_modeling", {}),
        "threat_modeling": workflow_run.threat_model if workflow_run and workflow_run.threat_model else outputs.get("threat_modeling", {}),
        "adrs": workflow_run.adrs if workflow_run and workflow_run.adrs else ([outputs["adrs"]] if "adrs" in outputs else []),
        "risks": outputs.get("risks", {}),
        "compliance": outputs.get("compliance", {}),
        "delivery": outputs.get("delivery", {}),
        "artifacts": [
            {
                "artifact_type": artifact.artifact_type,
                "file_name": artifact.file_name,
                "content_type": artifact.content_type,
            }
            for artifact in (workflow_run.artifacts if workflow_run else [])
        ],
    }


def _get_project_and_run(
    project_id: str,
    run_id: str | None,
    db,
    *,
    organization_id: str,
) -> tuple[Project, WorkflowRun | None]:
    project = db.scalar(
        select(Project)
        .options(
            selectinload(Project.workflow_runs).selectinload(WorkflowRun.agent_outputs),
            selectinload(Project.workflow_runs).selectinload(WorkflowRun.artifacts),
        )
        .where(Project.id == project_id, Project.organization_id == organization_id)
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    if run_id:
        workflow_run = next((run for run in project.workflow_runs if run.id == run_id), None)
        if not workflow_run:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Workflow run not found for this project.",
            )
        return project, workflow_run

    return project, (project.workflow_runs[0] if project.workflow_runs else None)


@router.post("/explain", response_model=GuideResponse)
async def explain_project_context(
    project_id: str,
    payload: ContextualGuideRequest,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> GuideResponse:
    project, workflow_run = _get_project_and_run(
        project_id, payload.run_id, db, organization_id=current_user.organization_id
    )
    response, _ = await generate_or_fallback(
        db=db,
        task_name="guide_contextual",
        brief=payload.prompt,
        response_model=GuideResponse,
        context={
            "topic": payload.topic,
            "workspace": _build_project_context(project, workflow_run),
        },
        is_demo=project.is_demo,
        organization_id=current_user.organization_id,
    )
    return response


@router.post("/ask", response_model=GuideResponse)
async def ask_about_project(
    project_id: str,
    payload: ProjectGuideRequest,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> GuideResponse:
    project, workflow_run = _get_project_and_run(
        project_id, payload.run_id, db, organization_id=current_user.organization_id
    )
    response, _ = await generate_or_fallback(
        db=db,
        task_name="guide_project_query",
        brief=payload.question,
        response_model=GuideResponse,
        context={
            "workspace": _build_project_context(project, workflow_run),
        },
        is_demo=project.is_demo,
        organization_id=current_user.organization_id,
    )
    return response
