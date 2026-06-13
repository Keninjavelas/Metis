from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, get_user_organization
from app.db.session import get_db
from app.models.entities import Organization, Project, User, UserRole, WorkflowRun
from app.schemas.api import ProjectRead
from app.services import audit, entitlements
from app.services.file_ingestion import extract_text_from_upload

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("", response_model=list[ProjectRead])
def list_projects(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[ProjectRead]:
    """Return only projects owned by the caller's organization."""
    projects = db.scalars(
        select(Project)
        .options(selectinload(Project.workflow_runs))
        .where(Project.organization_id == current_user.organization_id)
        .order_by(Project.created_at.desc())
    ).all()
    return [ProjectRead.model_validate(project) for project in projects]


@router.get("/{project_id}", response_model=ProjectRead)
def get_project(
    project_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectRead:
    project = db.scalar(
        select(Project)
        .options(
            selectinload(Project.workflow_runs).selectinload(WorkflowRun.agent_outputs),
            selectinload(Project.workflow_runs).selectinload(WorkflowRun.artifacts),
        )
        .where(Project.id == project_id, Project.organization_id == current_user.organization_id)
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    return ProjectRead.model_validate(project)


@router.post("", response_model=ProjectRead, status_code=status.HTTP_201_CREATED)
async def create_project(
    request: Request,
    name: str = Form(...),
    description: str = Form(default=""),
    requirements_text: str = Form(default=""),
    frameworks: str = Form(default="PCI DSS,SOC2"),
    file: UploadFile | None = File(default=None),
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectRead:
    # Enforce subscription tier: max_projects
    org = db.get(Organization, current_user.organization_id)
    entitlements.check_project_limit(db, org)

    # Only admin/architect may create projects
    if current_user.role not in {UserRole.ADMIN, UserRole.ARCHITECT}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires admin or architect role.",
        )

    source_text = requirements_text.strip()
    source_filename = None

    if file and file.filename:
        extracted = await extract_text_from_upload(file)
        source_text = extracted.text
        source_filename = extracted.filename

    if not source_text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide requirements text or upload a supported file.",
        )

    project = Project(
        name=name,
        description=description,
        source_text=source_text,
        source_filename=source_filename,
        frameworks=[item.strip() for item in frameworks.split(",") if item.strip()],
        organization_id=current_user.organization_id,
    )
    db.add(project)
    db.flush()
    entitlements.increment_usage(db, organization_id=org.id, metric="projects")
    audit.record(
        db,
        organization_id=org.id,
        actor=current_user,
        action="project.created",
        resource_type="project",
        resource_id=project.id,
        request=request,
        metadata={"name": project.name, "frameworks": project.frameworks},
    )
    db.commit()
    db.refresh(project)
    return ProjectRead.model_validate(project)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def archive_project(
    project_id: str,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    """Soft-archive a project (sets archived_at). Real deletion requires
    admin role and is exposed separately in Phase B."""
    if current_user.role not in {UserRole.ADMIN, UserRole.ARCHITECT}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires admin or architect role.",
        )
    project = db.scalar(
        select(Project).where(
            Project.id == project_id, Project.organization_id == current_user.organization_id
        )
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    project.archived_at = project.archived_at or __import__("datetime").datetime.now(__import__("datetime").UTC)
    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="project.archived",
        resource_type="project",
        resource_id=project.id,
        request=request,
    )
    db.commit()
