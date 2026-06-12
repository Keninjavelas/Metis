from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from datetime import UTC, datetime

from app.api.routes.organizations import require_role
from app.db.session import get_db
from app.models.entities import Organization, Project, WorkflowRun, UserRole
from app.schemas.domain import DemoScenario, GuideResponse
from app.schemas.api import ProjectRead
from app.services.demo_scenarios import DEMO_SCENARIOS, get_demo_scenario_by_id
from app.services.llm import generate_or_fallback
from app.workflows.orchestrator import execute_workflow

router = APIRouter(prefix="/demo", tags=["demo"])


class DemoGuideRequest(BaseModel):
    question: str = Field(min_length=1)


def _build_demo_workspace(scenario: DemoScenario) -> dict:
    return {
        "project": {
            "id": scenario.id,
            "name": scenario.title,
            "description": scenario.description,
            "frameworks": scenario.tags,
            "source_text": scenario.requirements_text,
        },
        "run": {
            "id": None,
            "status": "scenario",
            "summary": f"Demo scenario: {scenario.subtitle}",
        },
        "scores": {},
        "frameworks": scenario.tags,
        "requirements": {
            "functional_requirements": [line.strip("- ").strip() for line in scenario.requirements_text.splitlines() if line.strip().startswith("-")][:6],
        },
        "architecture": {},
        "review": {},
        "alternatives": [],
        "cost_modeling": {},
        "threat_modeling": {},
        "adrs": [],
        "risks": {},
        "compliance": {},
        "delivery": {},
        "artifacts": [],
        "demo_scenario": {
            "id": scenario.id,
            "title": scenario.title,
            "subtitle": scenario.subtitle,
            "description": scenario.description,
        },
    }


@router.get("/scenarios", response_model=list[DemoScenario])
def list_demo_scenarios() -> list[DemoScenario]:
    return DEMO_SCENARIOS


@router.post("/scenarios/{scenario_id}/guide/ask", response_model=GuideResponse)
async def ask_about_demo_scenario(
    scenario_id: str,
    payload: DemoGuideRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_role([UserRole.ADMIN, UserRole.ARCHITECT, UserRole.REVIEWER, UserRole.VIEWER])),
) -> GuideResponse:
    scenario = get_demo_scenario_by_id(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail="Demo scenario not found")

    response, _ = await generate_or_fallback(
        db=db,
        task_name="guide_project_query",
        brief=payload.question,
        response_model=GuideResponse,
        context={"workspace": _build_demo_workspace(scenario)},
        is_demo=True,
    )
    return response


@router.post("/scenarios/{scenario_id}/projects", response_model=ProjectRead, status_code=201)
async def create_demo_project(
    scenario_id: str,
    db: Session = Depends(get_db),
    current_user = Depends(require_role([UserRole.ADMIN, UserRole.ARCHITECT]))
) -> ProjectRead:
    scenario = get_demo_scenario_by_id(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail="Demo scenario not found")
    
    # Ensure there's at least one organization
    org = db.scalars(select(Organization)).first()
    if not org:
        org = Organization(name="Demo Organization")
        db.add(org)
        db.commit()
        db.refresh(org)
        
    # Create project
    project = Project(
        organization_id=org.id,
        name=scenario.title,
        description=scenario.description,
        source_text=scenario.requirements_text,
        source_filename=f"{scenario.id}.txt",
        frameworks=scenario.tags,
        is_demo=True,
        demo_scenario_id=scenario.id,
        created_at=datetime.now(UTC)
    )
    db.add(project)
    db.commit()
    db.refresh(project)

    try:
        await execute_workflow(db=db, project=project)
        db.refresh(project)
        return ProjectRead.model_validate(project)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Demo workflow failed: {str(e)}")
