from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import Project, User, WorkflowRun
from app.schemas.domain import GuideAnswer, GuideEvidence, GuideResponse
from app.services.llm import generate_or_fallback
from app.services.what_if_cache import cache as what_if_cache

router = APIRouter(prefix="/projects/{project_id}/guide", tags=["guide"])

CONTEXT_SECTIONS = [
    ("requirements", "Requirements"),
    ("pattern_selection", "Pattern selection"),
    ("architecture", "Architecture"),
    ("review", "Architecture review"),
    ("cost_modeling", "Cost model"),
    ("threat_modeling", "Threat model"),
    ("adrs", "Decision records"),
    ("risks", "Risk register"),
    ("compliance", "Compliance assessment"),
    ("delivery", "Delivery plan"),
]


class ContextualGuideRequest(BaseModel):
    topic: str = Field(min_length=1)
    prompt: str = Field(min_length=1)
    run_id: str | None = None
    workspace_view: str | None = None


class ProjectGuideRequest(BaseModel):
    question: str = Field(min_length=1)
    run_id: str | None = None
    workspace_view: str | None = None


class WhatIfRequest(BaseModel):
    """Request for 'what-if' analysis to challenge decisions and see ripple effects."""
    change_description: str = Field(min_length=1, description="Description of the proposed change")
    affected_artifacts: list[str] = Field(default_factory=list, description="Artifacts to regenerate (e.g., ['architecture', 'cost_modeling', 'adrs'])")
    run_id: str = Field(description="Workflow run ID to base the analysis on")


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


def _build_evidence(
    *,
    context: dict,
    metadata: dict,
    workspace_view: str | None,
) -> GuideEvidence:
    sources = [label for key, label in CONTEXT_SECTIONS if context.get(key)]
    if not sources and context.get("project", {}).get("source_text"):
        sources = ["Project brief"]
    run = context.get("run", {})
    if run.get("id") and run.get("status") == "completed" and len(sources) >= 5:
        confidence = "high"
        basis = f"{len(sources)} generated sections were available for grounding."
    elif run.get("id") and sources:
        confidence = "medium"
        basis = f"{len(sources)} generated section{'s' if len(sources) != 1 else ''} available for grounding."
    else:
        confidence = "low"
        basis = "No completed workflow run backs this answer."
    return GuideEvidence(
        generated_at=datetime.now(UTC),
        provider=metadata.get("provider_name") or "unknown",
        model=metadata.get("model_name"),
        workspace_view=workspace_view,
        context_sources=sources,
        evidence_confidence=confidence,
        confidence_basis=basis,
    )


@router.post("/explain", response_model=GuideAnswer)
async def explain_project_context(
    project_id: str,
    payload: ContextualGuideRequest,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> GuideAnswer:
    project, workflow_run = _get_project_and_run(
        project_id, payload.run_id, db, organization_id=current_user.organization_id
    )
    workspace = _build_project_context(project, workflow_run)
    response, metadata = await generate_or_fallback(
        db=db,
        task_name="guide_contextual",
        brief=payload.prompt,
        response_model=GuideResponse,
        context={
            "topic": payload.topic,
            "workspace": workspace,
            **({"workspace_view": payload.workspace_view} if payload.workspace_view else {}),
        },
        is_demo=project.is_demo,
        organization_id=current_user.organization_id,
    )
    if payload.topic and payload.topic not in response.title:
        response.title = f"{payload.topic} Explanation"
    return GuideAnswer(
        **response.model_dump(),
        evidence=_build_evidence(
            context=workspace, metadata=metadata, workspace_view=payload.workspace_view
        ),
    )


@router.post("/ask", response_model=GuideAnswer)
async def ask_about_project(
    project_id: str,
    payload: ProjectGuideRequest,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> GuideAnswer:
    project, workflow_run = _get_project_and_run(
        project_id, payload.run_id, db, organization_id=current_user.organization_id
    )
    workspace = _build_project_context(project, workflow_run)
    response, metadata = await generate_or_fallback(
        db=db,
        task_name="guide_project_query",
        brief=payload.question,
        response_model=GuideResponse,
        context={
            "workspace": workspace,
            **({"workspace_view": payload.workspace_view} if payload.workspace_view else {}),
        },
        is_demo=project.is_demo,
        organization_id=current_user.organization_id,
    )
    return GuideAnswer(
        **response.model_dump(),
        evidence=_build_evidence(
            context=workspace, metadata=metadata, workspace_view=payload.workspace_view
        ),
    )


@router.post("/what-if")
async def what_if_analysis(
    project_id: str,
    payload: WhatIfRequest,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    """
    Perform 'what-if' analysis to challenge decisions and see ripple effects.
    
    This endpoint allows users to propose changes (e.g., "What if we use AWS instead of Azure?")
    and see how that decision would ripple through the architecture, cost model, ADRs, and other artifacts.
    
    Uses caching for common scenarios to provide sub-5 second responses.
    """
    project, workflow_run = _get_project_and_run(
        project_id, payload.run_id, db, organization_id=current_user.organization_id
    )
    
    # Check cache first for performance
    cached_result = what_if_cache.get_cached_result(
        project_id=project_id,
        run_id=payload.run_id,
        change_description=payload.change_description,
        affected_artifacts=payload.affected_artifacts or ["architecture", "cost_modeling", "adrs"],
        project_source_text=project.source_text,
        project_updated_at=getattr(project, "updated_at", None) or getattr(project, "created_at", None),
    )
    
    if cached_result:
        return {
            "proposed_change": payload.change_description,
            "analysis": cached_result["analysis"],
            "affected_artifacts": payload.affected_artifacts or ["architecture", "cost_modeling", "adrs"],
            "current_run_id": payload.run_id,
            "recommendation": cached_result.get("recommendation", "needs_review"),
            "cached": True,
        }
    
    # Build context with current state
    context = _build_project_context(project, workflow_run)
    
    # Add the proposed change to context
    context["proposed_change"] = payload.change_description
    context["affected_artifacts"] = payload.affected_artifacts or ["architecture", "cost_modeling", "adrs"]
    
    # Build a comprehensive prompt for the what-if analysis
    prompt = f"""Analyze the impact of the following proposed change on the current architecture:

PROPOSED CHANGE: {payload.change_description}

CURRENT ARCHITECTURE:
{context.get('architecture', {})}

CURRENT COST MODEL:
{context.get('cost_modeling', {})}

CURRENT ADRs:
{context.get('adrs', {})}

Please analyze:
1. How this change would affect the architecture (services, datastores, deployment model)
2. How costs would change (estimate percentage change)
3. Which ADRs would need to be updated or created
4. Any new risks or compliance considerations
5. Overall recommendation (proceed with caution, recommended, or not recommended)

Provide specific, actionable insights with citations to the current architecture where relevant.
"""
    
    # Use the guide to analyze the change
    response, metadata = await generate_or_fallback(
        db=db,
        task_name="guide_project_query",
        brief=prompt,
        response_model=GuideResponse,
        context={
            "workspace": context,
        },
        is_demo=project.is_demo,
        organization_id=current_user.organization_id,
    )

    analysis_dump = response.model_dump()
    analysis_dump["evidence"] = _build_evidence(
        context=context, metadata=metadata, workspace_view="what-if"
    ).model_dump()

    # Cache the result for future use
    result_data = {
        "proposed_change": payload.change_description,
        "analysis": analysis_dump,
        "affected_artifacts": payload.affected_artifacts or ["architecture", "cost_modeling", "adrs"],
        "current_run_id": payload.run_id,
        "recommendation": _extract_recommendation(response.answer),
    }
    
    what_if_cache.cache_result(
        project_id=project_id,
        run_id=payload.run_id,
        change_description=payload.change_description,
        affected_artifacts=payload.affected_artifacts or ["architecture", "cost_modeling", "adrs"],
        result=result_data,
        project_source_text=project.source_text,
    )
    
    # Return structured what-if analysis
    return {
        **result_data,
        "cached": False,
    }


@router.get("/what-if/scenarios")
def get_precomputed_scenarios():
    """Get list of precomputed what-if scenarios for quick access."""
    return {
        "scenarios": what_if_cache.get_precomputed_scenarios(),
        "description": "These scenarios are pre-computed for fast responses. Custom scenarios will be computed on-demand and cached.",
    }


def _extract_recommendation(answer: str) -> str:
    """Extract a simple recommendation from the guide's answer."""
    answer_lower = answer.lower()
    if "recommended" in answer_lower and "not recommended" not in answer_lower:
        return "recommended"
    elif "not recommended" in answer_lower or "avoid" in answer_lower:
        return "not_recommended"
    elif "caution" in answer_lower or "careful" in answer_lower:
        return "proceed_with_caution"
    else:
        return "needs_review"
