from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.db.session import get_db
from app.models.entities import Project, WorkflowRun
from app.schemas.api import ProjectRead
from app.services.file_ingestion import extract_text_from_upload

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("", response_model=list[ProjectRead])
def list_projects(db=Depends(get_db)) -> list[ProjectRead]:
    projects = db.scalars(
        select(Project)
        .options(selectinload(Project.workflow_runs))
        .order_by(Project.created_at.desc())
    ).all()
    return [ProjectRead.model_validate(project) for project in projects]


@router.get("/{project_id}", response_model=ProjectRead)
def get_project(project_id: str, db=Depends(get_db)) -> ProjectRead:
    project = db.scalar(
        select(Project)
        .options(
            selectinload(Project.workflow_runs).selectinload(WorkflowRun.agent_outputs),
            selectinload(Project.workflow_runs).selectinload(WorkflowRun.artifacts),
        )
        .where(Project.id == project_id)
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    return ProjectRead.model_validate(project)


@router.post("", response_model=ProjectRead, status_code=status.HTTP_201_CREATED)
async def create_project(
    name: str = Form(...),
    description: str = Form(default=""),
    requirements_text: str = Form(default=""),
    frameworks: str = Form(default="PCI DSS,SOC2"),
    file: UploadFile | None = File(default=None),
    db=Depends(get_db),
) -> ProjectRead:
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
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return ProjectRead.model_validate(project)
