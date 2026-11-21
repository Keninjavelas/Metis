from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import (
    AgentOutput,
    Artifact,
    Organization,
    Project,
    User,
    UserRole,
    WorkflowRun,
)
from app.schemas.api import ProjectRead
from app.schemas.domain import (
    ADROutput,
    ArchitectureConnection,
    ArchitectureOutput,
    CloudCostEstimate,
    CostBreakdown,
    CostModelingOutput,
    RequirementsExtraction,
)
from app.services import audit, entitlements
from app.services.artifacts import ArtifactService, build_payload
from app.services.cloud_pricing_catalog import estimate_architecture_cost
from app.services.export_engine import MetisExportEngine
from app.services.file_ingestion import extract_text_from_upload
from app.services.jira_integration import JiraIntegration
from app.services.monte_carlo_cost import MonteCarloCostSimulator
from app.services.network_simulator import NetworkTopologySimulator
from app.services.prompt_refinery import Tier0PromptRefinery
from app.services.reverse_ingestion import reverse_ingestion_engine
from app.services.rollback_engine import RollbackEngine
from app.services.terraform_generator import detect_cloud_provider
from app.services.terraform_generator import generator as terraform_generator
from app.services.terraform_remediation import remediation_engine
from app.services.unified_state_graph import UnifiedStateGraph
from app.workflows.orchestrator import build_firm_signoff_ledger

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

    net_sim = NetworkTopologySimulator.simulate_topology(
        architecture.services,
        datastores=architecture.datastores,
        connections=architecture.connections,
    )
    usg_graph = UnifiedStateGraph.build_from_run(
        requirements=existing_req.model_dump(),
        architecture=architecture.model_dump(),
        adrs=workflow_run.adrs if workflow_run else None,
        terraform_hcl=final_hcl,
    )
    existing_threat_model = workflow_run.threat_model if workflow_run else None
    existing_compliance = None
    if workflow_run is not None:
        comp_out = next((o for o in workflow_run.agent_outputs if o.agent_name == "compliance"), None)
        if comp_out and isinstance(comp_out.json_output, dict):
            existing_compliance = comp_out.json_output
        if existing_threat_model is None:
            tm_out = next((o for o in workflow_run.agent_outputs if o.agent_name == "threat_modeling"), None)
            if tm_out and isinstance(tm_out.json_output, dict):
                existing_threat_model = tm_out.json_output

    rem_summary_payload = {
        "valid": remediation_result.get("valid", False),
        "clean": remediation_result.get("clean", False),
        "applied": remediation_result.get("applied", False),
        "iterations": remediation_result.get("iterations", 0),
        "remediation_trace": remediation_result.get("remediation_trace", []),
        "final_validation": remediation_result.get("final_validation", {}),
    }
    signoff_ledger = build_firm_signoff_ledger(
        engagement_name=project.name,
        cloud_provider=resolved_provider,
        architecture=architecture,
        network_simulation=net_sim,
        adrs=workflow_run.adrs if workflow_run else None,
        threat_model=existing_threat_model,
        compliance=existing_compliance,
        frameworks=list(project.frameworks or []),
        cost_modeling=cost_model,
        monte_carlo=mc_sim,
        remediation_metadata=rem_summary_payload,
        artifacts=list(workflow_run.artifacts or []) if workflow_run else [],
        baseline_registered=bool(workflow_run and workflow_run.artifacts),
        health_score=workflow_run.health_score if workflow_run else None,
        security_score=workflow_run.security_score if workflow_run else None,
        cost_efficiency_score=workflow_run.cost_efficiency_score if workflow_run else None,
    )
    signoff_payload = signoff_ledger.model_dump()

    if workflow_run is not None:
        for agent_name, data in (
            ("network_simulation", net_sim),
            ("unified_state_graph", usg_graph),
            ("firm_signoffs", signoff_payload),
        ):
            existing_row = next((o for o in workflow_run.agent_outputs if o.agent_name == agent_name), None)
            if existing_row is not None:
                existing_row.json_output = data
            else:
                db.add(
                    AgentOutput(
                        workflow_run_id=workflow_run.id,
                        agent_name=agent_name,
                        json_output=data,
                        execution_time_ms={"total": 0},
                        token_count={"input": 0, "output": 0},
                    )
                )
        existing_meta = dict(workflow_run.execution_time_ms) if isinstance(workflow_run.execution_time_ms, dict) else {}
        existing_meta["firm_signoffs"] = signoff_payload
        workflow_run.execution_time_ms = existing_meta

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
        "network_simulation": net_sim,
        "state_graph": usg_graph,
        "firm_signoffs": signoff_payload,
        "terraform_valid": remediation_result.get("valid", False),
        "validation_mode": (remediation_result.get("final_validation") or {}).get("validation_mode", "static"),
        "remediation_iterations": remediation_result.get("iterations", 0),
        "modified_code": final_hcl,
    }


class ReverseIngestPayload(BaseModel):
    terraform_code: str = Field(..., min_length=10, max_length=250_000)


@router.post("/{project_id}/reverse-ingest")
def reverse_ingest_project_hcl(
    project_id: str,
    payload: ReverseIngestPayload,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Reverse-engineer legacy Terraform HCL into a brief summary, ADR draft, and Mermaid diagram."""
    project = db.scalar(
        select(Project).where(
            Project.id == project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")
    return reverse_ingestion_engine.reverse_engineer_architecture(payload.terraform_code)


@router.get("/{project_id}/export-metis")
@router.get("/{project_id}/export-bundle")
def export_metis_archive(
    project_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Export the project's latest outputs and artifacts as a portable `.metis.zip` archive."""
    project = db.scalar(
        select(Project)
        .options(
            selectinload(Project.workflow_runs).selectinload(WorkflowRun.artifacts),
            selectinload(Project.workflow_runs).selectinload(WorkflowRun.agent_outputs),
        )
        .where(
            Project.id == project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    latest_run = max(project.workflow_runs, key=lambda r: r.started_at, default=None)
    artifacts_payload: list[dict[str, Any]] = []
    adrs_payload: list[dict[str, Any]] = []
    if latest_run is not None:
        for art in latest_run.artifacts:
            content: bytes | str = ""
            if art.file_path and Path(art.file_path).exists():
                content = Path(art.file_path).read_bytes()
            artifacts_payload.append({"filename": art.file_name, "type": art.artifact_type, "content": content})
        adr_out = next((o for o in latest_run.agent_outputs if o.agent_name == "adrs"), None)
        if adr_out and isinstance(adr_out.json_output, dict):
            adrs_payload = list(adr_out.json_output.get("adrs") or [])

    archive_bytes = MetisExportEngine.export_project_zip(
        project_id=project.id,
        project_name=project.name,
        brief=project.source_text or "",
        artifacts=artifacts_payload,
        adrs=adrs_payload,
    )
    return Response(
        content=archive_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{project.id}.metis.zip"'},
    )


class RefineBriefPayload(BaseModel):
    brief: str = Field(..., min_length=1, max_length=100_000)


@router.post("/refine-brief")
def refine_project_brief(
    payload: RefineBriefPayload,
    current_user: User = Depends(get_current_user),
):
    """Run Tier0PromptRefinery to compress requirements and extract hard constraints & scale hints."""
    return Tier0PromptRefinery.refine_brief(payload.brief)


class ImportInfraPayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    raw_content: str = Field(..., min_length=10, max_length=250_000)
    description: str | None = None


@router.post("/import-infra", response_model=ProjectRead, status_code=201)
def import_existing_infrastructure(
    payload: ImportInfraPayload,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Import raw HCL, .tfstate, or docker-compose.yml into a populated Project + WorkflowRun."""
    org = db.get(Organization, current_user.organization_id)
    if org is not None:
        entitlements.check_project_limit(db, org)

    parsed = reverse_ingestion_engine.reverse_engineer_architecture(payload.raw_content)
    arch_out = ArchitectureOutput(
        services=parsed["services"],
        datastores=parsed["datastores"],
        apis=[],
        connections=[ArchitectureConnection(**c) for c in parsed["connections"]],
        deployment_model="Imported Infrastructure",
        scaling_strategy="Baseline Parity",
        infrastructure_provider=parsed["provider"],
    )
    req_out = RequirementsExtraction(
        functional_requirements=parsed["inferred_requirements"],
        non_functional_requirements=[f"Preserve {parsed['source_format']} resource topology"],
        constraints=[f"Provider: {parsed['provider'].upper()}"],
        assumptions=[],
        stakeholders=["Cloud Operations", "Security Engineering"],
    )

    sku_est = estimate_architecture_cost(arch_out, provider=parsed["provider"])
    mc_sim = MonteCarloCostSimulator.run_simulation(
        base_monthly_cost=sku_est["monthly_total"],
        component_breakdown=sku_est["breakdown"],
    )
    net_sim = NetworkTopologySimulator.simulate_topology(
        arch_out.services,
        datastores=arch_out.datastores,
        connections=arch_out.connections,
    )
    risks_dict = {
        "risks": [
            {
                "title": f"Drift and IAM baseline review for {parsed['provider'].upper()} import",
                "category": "Governance",
                "severity": "Medium",
                "mitigation": "Monitor drift with Guardian and lock baseline snapshot.",
            }
        ]
    }
    compliance_dict = {
        "frameworks": [
            {
                "name": fw,
                "controls": ["Asset inventory baseline captured", "Encryption audit recommended"],
                "gaps": [],
                "recommendations": ["Enable automated Guardian drift scans"],
            }
            for fw in parsed["frameworks"]
        ]
    }
    adr_item = parsed["generated_adr"]
    delivery_dict = {
        "epics": ["Infrastructure Baseline Adoption"],
        "stories": ["Validate imported state against security policy"],
        "tasks": ["Enable Metis Guardian continuous drift detection"],
    }
    tf_hcl = payload.raw_content if parsed["source_format"] == "hcl" else terraform_generator.generate(
        architecture=arch_out,
        requirements=req_out,
        provider=parsed["provider"] if parsed["provider"] in {"aws", "azure", "gcp"} else "aws",
    )
    usg = UnifiedStateGraph.build_from_run(
        requirements=req_out.model_dump(),
        architecture=arch_out.model_dump(),
        risks=risks_dict,
        compliance=compliance_dict,
        adrs=[adr_item],
        terraform_hcl=tf_hcl,
    )

    project = Project(
        organization_id=current_user.organization_id,
        name=payload.name.strip(),
        description=(payload.description or parsed["generated_brief"])[:500],
        source_text=payload.raw_content,
        source_filename=f"imported.{parsed['source_format']}",
        frameworks=parsed["frameworks"],
    )
    db.add(project)
    db.flush()

    cost_model = CostModelingOutput(
        estimates=[
            CloudCostEstimate(
                provider=parsed["provider"].upper(),
                monthly_total=sku_est["monthly_total"],
                annual_total=sku_est["annual_total"],
                breakdown=CostBreakdown(**sku_est["breakdown"]),
                optimization_opportunities=sku_est.get("optimization_opportunities", []),
            )
        ],
        monte_carlo=mc_sim,
    )
    workflow_run = WorkflowRun(
        project_id=project.id,
        status="completed",
        version=1,
        provider_used="reverse_ingestion",
        estimated_monthly_cost=sku_est["monthly_total"],
        estimated_annual_cost=sku_est["annual_total"],
        cost_breakdown={parsed["provider"]: sku_est, "monte_carlo": mc_sim},
        adrs=[adr_item],
        health_score=82,
        security_score=80,
        scalability_score=80,
        reliability_score=84,
        cost_efficiency_score=82,
        maintainability_score=84,
        summary=parsed["generated_brief"],
    )
    db.add(workflow_run)
    db.flush()

    for agent_name, data in (
        ("requirements", req_out.model_dump()),
        ("architecture", arch_out.model_dump()),
        ("cost_modeling", cost_model.model_dump()),
        ("risks", risks_dict),
        ("compliance", compliance_dict),
        ("adrs", adr_item),
        ("delivery", delivery_dict),
        ("network_simulation", net_sim),
        ("unified_state_graph", usg),
    ):
        db.add(
            AgentOutput(
                workflow_run_id=workflow_run.id,
                agent_name=agent_name,
                json_output=data,
                execution_time_ms={"total": 0},
                token_count={"input": 0, "output": 0},
            )
        )

    art_payload = build_payload(
        req_out,
        arch_out,
        **{"cost_modeling": cost_model},
        risks=type("_R", (), {"model_dump": lambda self: risks_dict})(),
        compliance=type("_C", (), {"model_dump": lambda self: compliance_dict})(),
        delivery=type("_D", (), {"model_dump": lambda self: delivery_dict})(),
    )
    ArtifactService(db).generate_all(
        workflow_run=workflow_run,
        project_name=project.name,
        payload=art_payload,
        terraform_code_override=tf_hcl,
    )
    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="project.imported_infra",
        resource_type="project",
        resource_id=project.id,
        request=request,
        metadata={"source_format": parsed["source_format"], "resources": parsed["ingested_resources_count"]},
    )
    db.commit()
    db.refresh(project)
    return project


@router.get("/{project_id}/state-graph")
def get_project_state_graph(
    project_id: str,
    impact_node: str | None = None,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the project's UnifiedStateGraph DAG and optional node failure impact analysis."""
    project = db.scalar(
        select(Project).where(
            Project.id == project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    latest_run = db.scalar(
        select(WorkflowRun).where(WorkflowRun.project_id == project.id).order_by(WorkflowRun.started_at.desc())
    )
    if not latest_run:
        return {"nodes": [], "edges": [], "summary": {"total_nodes": 0, "total_edges": 0}}

    usg_out = db.scalar(
        select(AgentOutput).where(
            AgentOutput.workflow_run_id == latest_run.id,
            AgentOutput.agent_name == "unified_state_graph",
        )
    )
    graph = usg_out.json_output if usg_out and isinstance(usg_out.json_output, dict) else None
    if graph is None:
        outputs = {o.agent_name: o.json_output for o in latest_run.agent_outputs}
        tf_art = db.scalar(
            select(Artifact).where(
                Artifact.workflow_run_id == latest_run.id,
                Artifact.file_name == "main.tf",
            )
        )
        hcl = Path(tf_art.file_path).read_text(encoding="utf-8") if tf_art and tf_art.file_path and Path(tf_art.file_path).exists() else ""
        graph = UnifiedStateGraph.build_from_run(
            requirements=outputs.get("requirements"),
            architecture=outputs.get("architecture"),
            risks=outputs.get("risks"),
            compliance=outputs.get("compliance"),
            adrs=latest_run.adrs,
            terraform_hcl=hcl,
        )
    result = dict(graph)
    if impact_node:
        result["impact_analysis"] = UnifiedStateGraph.impact_analysis(graph, impact_node)
    return result


class NetworkSimPayload(BaseModel):
    primary_region: str = "us-east-1"
    failover_region: str | None = None


@router.post("/{project_id}/simulate-network")
def simulate_project_network(
    project_id: str,
    payload: NetworkSimPayload,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Run directed-graph latency, SLA, and SPOF analysis on the latest architecture."""
    project = db.scalar(
        select(Project).where(
            Project.id == project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")
    latest_run = db.scalar(
        select(WorkflowRun).where(WorkflowRun.project_id == project.id).order_by(WorkflowRun.started_at.desc())
    )
    arch_out = (
        db.scalar(
            select(AgentOutput).where(
                AgentOutput.workflow_run_id == latest_run.id,
                AgentOutput.agent_name == "architecture",
            )
        )
        if latest_run
        else None
    )
    arch = arch_out.json_output if arch_out and isinstance(arch_out.json_output, dict) else {}
    return NetworkTopologySimulator.simulate_topology(
        arch.get("services") or [],
        primary_region=payload.primary_region,
        failover_region=payload.failover_region,
        datastores=arch.get("datastores") or [],
        connections=arch.get("connections") or [],
    )


@router.post("/{project_id}/rollback")
def generate_project_rollback(
    project_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Synthesize a state-diff rollback manifest and recovery script against the prior run."""
    project = db.scalar(
        select(Project).where(
            Project.id == project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    runs = list(
        db.scalars(
            select(WorkflowRun).where(WorkflowRun.project_id == project.id).order_by(WorkflowRun.started_at.desc())
        )
    )
    if not runs:
        raise HTTPException(status_code=404, detail="No workflow runs found for project.")

    def _run_hcl(run_obj: WorkflowRun) -> str | None:
        art = db.scalar(
            select(Artifact).where(
                Artifact.workflow_run_id == run_obj.id,
                Artifact.file_name == "main.tf",
            )
        )
        if art and art.file_path and Path(art.file_path).exists():
            return Path(art.file_path).read_text(encoding="utf-8")
        return None

    target_hcl = _run_hcl(runs[0]) or ""
    prev_hcl = _run_hcl(runs[1]) if len(runs) > 1 else None
    plan = RollbackEngine.generate_recovery_plan(target_hcl, previous_tf_code=prev_hcl)
    return {
        "project_id": project.id,
        "run_id": runs[0].id,
        **plan,
    }


class DeliveryJiraSyncPayload(BaseModel):
    project_key: str = Field(default="METIS", min_length=1, max_length=20)
    base_url: str | None = None
    email: str | None = None
    api_token: str | None = None


@router.post("/{project_id}/delivery/sync-jira")
async def sync_delivery_to_jira(
    project_id: str,
    payload: DeliveryJiraSyncPayload,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Push delivery epics/tasks and remediation items to Jira or export Jira-ready JSON/CSV payload."""
    project = db.scalar(
        select(Project).where(
            Project.id == project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found")

    latest_run = db.scalar(
        select(WorkflowRun).where(WorkflowRun.project_id == project.id).order_by(WorkflowRun.started_at.desc())
    )
    if not latest_run:
        raise HTTPException(status_code=404, detail="No workflow runs found.")

    outputs = {o.agent_name: o.json_output for o in latest_run.agent_outputs}
    delivery = outputs.get("delivery") or {}
    items = [
        {"type": "Epic", "summary": str(e)} for e in (delivery.get("epics") or [])
    ] + [
        {"type": "Story", "summary": str(s)} for s in (delivery.get("stories") or [])
    ] + [
        {"type": "Task", "summary": str(t)} for t in (delivery.get("tasks") or [])
    ]

    if payload.base_url and payload.email and payload.api_token:
        client = JiraIntegration(payload.base_url, payload.email, payload.api_token)
        adrs = [ADROutput(**a) for a in (latest_run.adrs or []) if isinstance(a, dict)]
        created = []
        for adr in adrs[:5]:
            res = await client.create_adr_ticket(payload.project_key, adr, project.name)
            created.append(res.get("key") or res.get("id"))
        link_entry = {"provider": "jira", "mode": "live", "project_key": payload.project_key, "keys": created}
        latest_run.integration_links = [*(latest_run.integration_links or []), link_entry]
        db.commit()
        return {"status": "synced", "mode": "live", "ticket_keys": created, "items_count": len(items)}

    csv_lines = ["Issue Type,Summary,Project Key"] + [
        f'{item["type"]},"{item["summary"].replace(chr(34), chr(39))}",{payload.project_key}'
        for item in items
    ]
    link_entry = {
        "provider": "jira",
        "mode": "export",
        "project_key": payload.project_key,
        "items_count": len(items),
    }
    latest_run.integration_links = [*(latest_run.integration_links or []), link_entry]
    db.commit()
    return {
        "status": "exported",
        "mode": "export",
        "project_key": payload.project_key,
        "items": items,
        "csv": "\n".join(csv_lines),
    }
