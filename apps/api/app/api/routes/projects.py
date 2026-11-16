from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import (
    AgentOutput,
    Organization,
    Project,
    User,
    UserRole,
    WorkflowRun,
)
from app.schemas.api import ProjectRead
from app.schemas.domain import (
    ArchitectureConnection,
    ArchitectureOutput,
    CloudCostEstimate,
    CostBreakdown,
    CostModelingOutput,
    RequirementsExtraction,
)
from app.services import audit, entitlements
from app.services.cloud_pricing_catalog import estimate_architecture_cost
from app.services.file_ingestion import extract_text_from_upload
from app.services.monte_carlo_cost import MonteCarloCostSimulator
from app.services.terraform_generator import detect_cloud_provider
from app.services.terraform_generator import generator as terraform_generator
from app.services.terraform_remediation import remediation_engine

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


class TopologyNodePayload(BaseModel):
    id: str
    label: str
    type: str = "service"
    kind: str | None = None
    provider: str | None = None
    description: str | None = None
    isDatabase: bool | None = None
    isApi: bool | None = None
    isSecurity: bool | None = None


class TopologyEdgePayload(BaseModel):
    id: str | None = None
    source: str
    target: str
    label: str | None = None


class TopologyRecalculateRequest(BaseModel):
    run_id: str | None = None
    provider: str | None = None
    nodes: list[TopologyNodePayload] = Field(default_factory=list)
    edges: list[TopologyEdgePayload] = Field(default_factory=list)


@router.post("/{project_id}/topology/recalculate")
async def recalculate_topology(
    project_id: str,
    payload: TopologyRecalculateRequest,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
    _quota=Depends(entitlements.require_monte_carlo_quota),
) -> dict[str, Any]:
    """Persist bidirectional canvas mutations and recompute SKU costs + validated Terraform HCL."""
    if current_user.role not in {UserRole.ADMIN, UserRole.ARCHITECT}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires admin or architect role.",
        )

    entitlements.increment_usage(
        db, organization_id=current_user.organization_id, metric="monte_carlo_runs"
    )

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

    workflow_run: WorkflowRun | None = None
    if payload.run_id:
        workflow_run = next((r for r in project.workflow_runs if r.id == payload.run_id), None)
    elif project.workflow_runs:
        workflow_run = project.workflow_runs[0]

    label_by_id = {node.id: node.label for node in payload.nodes}
    services: list[dict[str, str]] = []
    datastores: list[str] = []
    apis: list[str] = []

    for node in payload.nodes:
        ntype = (node.type or "").lower()
        nkind = (node.kind or "").lower()
        if node.isDatabase or nkind == "data" or any(k in ntype for k in ("db", "data", "cache", "redis", "sql", "storage")):
            datastores.append(node.label)
        elif node.isApi or nkind == "api" or "api" in ntype or "gateway" in ntype:
            apis.append(node.label)
        else:
            services.append(
                {
                    "name": node.label,
                    "responsibility": node.description or f"Canvas component ({node.type})",
                }
            )

    connections = [
        ArchitectureConnection(
            source=label_by_id.get(edge.source, edge.source),
            target=label_by_id.get(edge.target, edge.target),
            label=edge.label or "connects",
        )
        for edge in payload.edges
    ]

    existing_arch = None
    existing_req = RequirementsExtraction()
    if workflow_run:
        for out in workflow_run.agent_outputs:
            if out.agent_name == "architecture" and isinstance(out.json_output, dict):
                existing_arch = out.json_output
            elif out.agent_name == "requirements" and isinstance(out.json_output, dict):
                existing_req = RequirementsExtraction(**out.json_output)

    resolved_provider = detect_cloud_provider(
        {"infrastructure_provider": payload.provider} if payload.provider else existing_arch,
        existing_req,
        project.source_text,
    )
    architecture = ArchitectureOutput(
        services=services or (existing_arch.get("services", []) if existing_arch else []),
        datastores=datastores or (existing_arch.get("datastores", []) if existing_arch else []),
        apis=apis or (existing_arch.get("apis", []) if existing_arch else []),
        connections=connections,
        deployment_model=(existing_arch or {}).get("deployment_model", "Multi-AZ Cloud"),
        scaling_strategy=(existing_arch or {}).get("scaling_strategy", "Horizontal Auto-scaling"),
        infrastructure_provider=resolved_provider,
    )

    sku_est = estimate_architecture_cost(architecture, provider=resolved_provider)
    mc_sim = MonteCarloCostSimulator.run_simulation(
        sku_est["monthly_total"],
        num_simulations=2000,
        component_breakdown=sku_est["monte_carlo_components"],
    )
    cost_model = CostModelingOutput(
        estimates=[
            CloudCostEstimate(
                provider=sku_est["provider"],
                monthly_total=sku_est["monthly_total"],
                annual_total=sku_est["annual_total"],
                breakdown=CostBreakdown(**sku_est["breakdown"]),
                cost_drivers=sku_est["cost_drivers"],
                optimization_opportunities=sku_est["optimization_opportunities"],
            )
        ],
        growth_projections={"year_1": sku_est["annual_total"], "year_2": round(sku_est["annual_total"] * 1.45, 2)},
        monte_carlo=mc_sim,
    )

    raw_hcl = terraform_generator.generate(
        architecture=architecture,
        requirements=existing_req,
        provider=resolved_provider,
    )
    remediation_result = await remediation_engine.apply_remediation(
        raw_hcl,
        db=db,
        organization_id=current_user.organization_id,
        is_demo=project.is_demo,
        max_iterations=2,
    )
    final_hcl = remediation_result.get("modified_code") or raw_hcl

    if workflow_run is not None:
        workflow_run.estimated_monthly_cost = sku_est["monthly_total"]
        workflow_run.estimated_annual_cost = sku_est["annual_total"]
        workflow_run.cost_breakdown = {
            sku_est["provider"]: cost_model.estimates[0].model_dump(),
            "monte_carlo": mc_sim,
        }
        arch_row = next((o for o in workflow_run.agent_outputs if o.agent_name == "architecture"), None)
        if arch_row:
            arch_row.json_output = architecture.model_dump()
        cost_row = next((o for o in workflow_run.agent_outputs if o.agent_name == "cost_modeling"), None)
        if cost_row:
            cost_row.json_output = cost_model.model_dump()
        rem_row = next((o for o in workflow_run.agent_outputs if o.agent_name == "terraform_remediation"), None)
        rem_payload = {
            "valid": remediation_result.get("valid", False),
            "clean": remediation_result.get("clean", False),
            "applied": remediation_result.get("applied", False),
            "iterations": remediation_result.get("iterations", 0),
            "remediation_trace": remediation_result.get("remediation_trace", []),
            "final_validation": remediation_result.get("final_validation", {}),
        }
        if rem_row:
            rem_row.json_output = rem_payload
        else:
            db.add(
                AgentOutput(
                    workflow_run_id=workflow_run.id,
                    agent_name="terraform_remediation",
                    json_output=rem_payload,
                    execution_time_ms={"total": 0},
                    token_count={"input": 0, "output": 0},
                )
            )
        tf_artifact = next(
            (a for a in workflow_run.artifacts if a.artifact_type == "terraform" and a.file_name == "main.tf"),
            None,
        )
        if tf_artifact and tf_artifact.file_path:
            Path(tf_artifact.file_path).write_text(final_hcl, encoding="utf-8")

    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="project.topology_recalculated",
        resource_type="project",
        resource_id=project.id,
        request=request,
        metadata={
            "provider": resolved_provider,
            "node_count": len(payload.nodes),
            "edge_count": len(payload.edges),
            "monthly_cost": sku_est["monthly_total"],
            "terraform_valid": remediation_result.get("valid", False),
        },
    )
    db.commit()

    return {
        "project_id": project.id,
        "run_id": workflow_run.id if workflow_run else None,
        "provider": resolved_provider,
        "monthly_cost": sku_est["monthly_total"],
        "annual_cost": sku_est["annual_total"],
        "breakdown": sku_est["breakdown"],
        "monte_carlo": mc_sim,
        "terraform_valid": remediation_result.get("valid", False),
        "validation_mode": (remediation_result.get("final_validation") or {}).get("validation_mode", "static"),
        "remediation_iterations": remediation_result.get("iterations", 0),
        "modified_code": final_hcl,
    }
