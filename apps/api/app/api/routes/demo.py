from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_role
from app.db.session import get_db
from app.models.entities import Organization, Project, User, UserRole
from app.schemas.api import ProjectRead
from app.schemas.domain import DemoScenario, GuideResponse
from app.services import audit, entitlements
from app.services.demo_scenarios import DEMO_SCENARIOS, get_demo_scenario_by_id
from app.services.demo_validation import DemoValidationService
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
        organization_id=current_user.organization_id,
    )
    return response


@router.post("/scenarios/{scenario_id}/projects", response_model=ProjectRead, status_code=201)
async def create_demo_project(
    scenario_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectRead:
    scenario = get_demo_scenario_by_id(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail="Demo scenario not found")
    if current_user.role not in {UserRole.ADMIN, UserRole.ARCHITECT}:
        raise HTTPException(
            status_code=403,
            detail="Requires admin or architect role to launch demos.",
        )

    org = db.get(Organization, current_user.organization_id)
    if org is None:
        raise HTTPException(
            status_code=403,
            detail="User is not associated with an organization.",
        )
    entitlements.check_project_limit(db, org)

    project = Project(
        organization_id=org.id,
        name=scenario.title,
        description=scenario.description,
        source_text=scenario.requirements_text,
        source_filename=f"{scenario.id}.txt",
        frameworks=scenario.tags,
        is_demo=True,
        demo_scenario_id=scenario.id,
        created_at=datetime.now(UTC),
    )
    db.add(project)
    db.flush()
    entitlements.increment_usage(db, organization_id=org.id, metric="projects")
    audit.record(
        db,
        organization_id=org.id,
        actor=current_user,
        action="demo.project_created",
        resource_type="project",
        resource_id=project.id,
        request=request,
        metadata={"scenario_id": scenario.id},
    )
    db.commit()
    db.refresh(project)

    try:
        await execute_workflow(
            db=db, project=project, organization_id=org.id
        )
        db.refresh(project)
        return ProjectRead.model_validate(project)
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Demo workflow failed: {e!s}"
        )


@router.get("/validate")
def validate_demo_scenarios(db: Session = Depends(get_db)) -> dict:
    """Verify all demo scenarios and capture completeness via DemoValidationService."""
    results = [DemoValidationService.validate_scenario(sc) for sc in DEMO_SCENARIOS]
    return {
        "status": "ok" if all(item["valid"] for item in results) else "degraded",
        "scenarios": results,
    }
