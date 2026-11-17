from __future__ import annotations

import json
import zipfile
from pathlib import Path
from textwrap import wrap
from typing import Any

from docx import Document
from PIL import Image, ImageDraw, ImageFont
from pptx import Presentation
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import Artifact, WorkflowRun
from app.schemas.domain import (
    ArchitectureOutput,
    BoardroomDebateOutput,
    ComplianceOutput,
    CostModelingOutput,
    DeliveryPlanOutput,
    RequirementsExtraction,
    RiskOutput,
)
from app.services.export_engine import MetisExportEngine
from app.services.gitops_generator import GitOpsGenerator
from app.services.rollback_engine import RollbackEngine
from app.services.storage import StorageService
from app.services.terraform_generator import detect_cloud_provider
from app.services.terraform_generator import generator as terraform_generator


class ArtifactService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.storage = StorageService()

    def generate_all(
        self,
        *,
        workflow_run: WorkflowRun,
        project_name: str,
        payload: dict[str, Any],
        terraform_code_override: str | None = None,
        remediation_report: dict[str, Any] | None = None,
    ) -> list[Artifact]:
        run_dir = settings.artifact_directory / workflow_run.id
        run_dir.mkdir(parents=True, exist_ok=True)

        artifacts = []
        artifacts.extend(self._write_json_exports(run_dir, workflow_run, payload))
        artifacts.append(self._write_docx(run_dir, workflow_run, project_name, payload))
        artifacts.append(self._write_pptx(run_dir, workflow_run, project_name, payload))
        artifacts.append(self._write_pdf(run_dir, workflow_run, project_name, payload))
        artifacts.extend(self._write_diagrams(run_dir, workflow_run, payload))
        artifacts.append(
            self._write_terraform(
                run_dir,
                workflow_run,
                project_name,
                payload,
                terraform_code_override=terraform_code_override,
                remediation_report=remediation_report,
            )
        )
        artifacts.extend(
            self._write_rollback_artifacts(
                run_dir,
                workflow_run,
                target_tf_path=run_dir / "main.tf",
            )
        )
        artifacts.extend(
            self._write_gitops_artifacts(
                run_dir,
                workflow_run,
                project_name=project_name,
                payload=payload,
            )
        )
        
        # Save artifacts to DB so we can reference them in the bundle
        self.db.add_all(artifacts)
        self.db.commit()
        for artifact in artifacts:
            self.db.refresh(artifact)
            
        # Create the zip bundle
        bundle = self._create_bundle(run_dir, workflow_run, artifacts)
        self.db.add(bundle)
        self.db.commit()
        self.db.refresh(bundle)
        
        artifacts.append(bundle)
        return artifacts

    def _create_bundle(self, run_dir: Path, workflow_run: WorkflowRun, artifacts: list[Artifact]) -> Artifact:
        bundle_path = run_dir / "project-bundle.zip"
        with zipfile.ZipFile(bundle_path, "w", zipfile.ZIP_DEFLATED) as zipf:
            for artifact in artifacts:
                zipf.write(artifact.file_path, arcname=artifact.file_name)
        
        return self._register(workflow_run, "bundle", bundle_path, "application/zip")

    def _register(self, workflow_run: WorkflowRun, artifact_type: str, path: Path, content_type: str) -> Artifact:
        storage_key = f"{workflow_run.id}/{path.name}"
        storage_url = self.storage.upload(path, storage_key)
        return Artifact(
            workflow_run_id=workflow_run.id,
            artifact_type=artifact_type,
            file_name=path.name,
            file_path=str(path.resolve()),
            content_type=content_type,
            storage_url=storage_url,
        )

    def _write_json_exports(self, run_dir: Path, workflow_run: WorkflowRun, payload: dict[str, Any]) -> list[Artifact]:
        artifacts = []
        for key, value in payload.items():
            path = run_dir / f"{key}.json"
            path.write_text(json.dumps(value, indent=2), encoding="utf-8")
            artifacts.append(self._register(workflow_run, "json", path, "application/json"))
        return artifacts

    def _write_docx(self, run_dir: Path, workflow_run: WorkflowRun, project_name: str, payload: dict[str, Any]) -> Artifact:
        document = Document()
        document.add_heading(f"Metis Architecture Report: {project_name}", level=0)

        for title, content in payload.items():
            document.add_heading(title.replace("_", " ").title(), level=1)
            document.add_paragraph(json.dumps(content, indent=2))

        path = run_dir / "architecture-report.docx"
        document.save(path)
        return self._register(
            workflow_run,
            "docx",
            path,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )

    def _write_pptx(self, run_dir: Path, workflow_run: WorkflowRun, project_name: str, payload: dict[str, Any]) -> Artifact:
        presentation = Presentation()

        title_slide = presentation.slides.add_slide(presentation.slide_layouts[0])
        title_slide.shapes.title.text = "Metis Executive Summary"
        title_slide.placeholders[1].text = project_name

        summary_slide = presentation.slides.add_slide(presentation.slide_layouts[1])
        summary_slide.shapes.title.text = "Architecture Overview"
        summary_body = summary_slide.placeholders[1].text_frame
        summary_body.text = payload["architecture"].get("deployment_model") or "Architecture Overview"
        for service in payload["architecture"].get("services", [])[:5]:
            paragraph = summary_body.add_paragraph()
            paragraph.text = f"{service.get('name', 'Service')}: {service.get('responsibility', '')}"
            paragraph.level = 1

        risks = payload["risks"].get("risks", [])
        risk_slide = presentation.slides.add_slide(presentation.slide_layouts[1])
        risk_slide.shapes.title.text = "Top Risks"
        risk_body = risk_slide.placeholders[1].text_frame
        risk_body.text = risks[0].get("title", "No risks identified") if risks else "No risks identified"
        for risk in risks[1:4]:
            paragraph = risk_body.add_paragraph()
            paragraph.text = f"{risk.get('severity', 'Medium')} - {risk.get('title', 'Risk')}"
            paragraph.level = 1

        epics = payload["delivery"].get("epics", [])
        roadmap_slide = presentation.slides.add_slide(presentation.slide_layouts[1])
        roadmap_slide.shapes.title.text = "Delivery Roadmap"
        roadmap_body = roadmap_slide.placeholders[1].text_frame
        roadmap_body.text = epics[0] if epics else "No delivery epics defined"
        for epic in epics[1:]:
            paragraph = roadmap_body.add_paragraph()
            paragraph.text = epic
            paragraph.level = 1

        path = run_dir / "executive-summary.pptx"
        presentation.save(path)
        return self._register(
            workflow_run,
            "pptx",
            path,
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        )

    def _write_pdf(self, run_dir: Path, workflow_run: WorkflowRun, project_name: str, payload: dict[str, Any]) -> Artifact:
        path = run_dir / "metis-report.pdf"
        pdf = canvas.Canvas(str(path), pagesize=letter)
        _width, height = letter
        y = height - 50

        def write_line(text: str, *, size: int = 11, gap: int = 18) -> None:
            nonlocal y
            if y < 60:
                pdf.showPage()
                y = height - 50
            pdf.setFont("Helvetica", size)
            pdf.drawString(40, y, text[:110])
            y -= gap

        write_line(f"Metis Delivery Report: {project_name}", size=18, gap=28)
        for section, content in payload.items():
            write_line(section.replace("_", " ").title(), size=14, gap=22)
            for line in wrap(json.dumps(content), width=105):
                write_line(line)
            y -= 8

        pdf.save()
        return self._register(workflow_run, "pdf", path, "application/pdf")

    def _write_diagrams(self, run_dir: Path, workflow_run: WorkflowRun, payload: dict[str, Any]) -> list[Artifact]:
        services = payload["architecture"]["services"]
        svg_path = run_dir / "architecture-diagram.svg"
        png_path = run_dir / "architecture-diagram.png"
        mermaid_path = run_dir / "architecture-diagram.mmd"

        nodes = services[:6]
        width = 1100
        height = 520
        node_width = 260
        node_height = 88
        padding_x = 70
        padding_y = 70
        cols = 3

        svg_parts = [
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}">',
            '<rect width="100%" height="100%" fill="#f4efe7" />',
            '<text x="40" y="40" font-size="26" font-family="Arial" fill="#1f2937">Metis Architecture Diagram</text>',
        ]
        image = Image.new("RGB", (width, height), "#f4efe7")
        draw = ImageDraw.Draw(image)
        font = ImageFont.load_default()

        mermaid_lines = ["flowchart TD"]

        for index, service in enumerate(nodes):
            row = index // cols
            col = index % cols
            x = padding_x + col * (node_width + 50)
            y = padding_y + row * (node_height + 80)
            color = "#173f5f" if index % 2 == 0 else "#c65d3a"
            svg_parts.append(
                f'<rect x="{x}" y="{y}" rx="22" ry="22" width="{node_width}" height="{node_height}" fill="{color}" />'
            )
            svg_parts.append(
                f'<text x="{x + 16}" y="{y + 32}" font-size="18" font-family="Arial" fill="#ffffff">{service["name"]}</text>'
            )
            svg_parts.append(
                f'<text x="{x + 16}" y="{y + 56}" font-size="12" font-family="Arial" fill="#e5e7eb">{service["responsibility"][:42]}</text>'
            )
            draw.rounded_rectangle((x, y, x + node_width, y + node_height), radius=22, fill=color)
            draw.text((x + 16, y + 18), service["name"], fill="white", font=font)
            draw.text((x + 16, y + 46), service["responsibility"][:40], fill="#ecfeff", font=font)
            mermaid_lines.append(f'    S{index}["{service["name"]}"]')

            if index > 0:
                previous = index - 1
                prev_row = previous // cols
                prev_col = previous % cols
                prev_x = padding_x + prev_col * (node_width + 50) + node_width
                prev_y = padding_y + prev_row * (node_height + 80) + (node_height / 2)
                current_x = x
                current_y = y + (node_height / 2)
                svg_parts.append(
                    f'<line x1="{prev_x}" y1="{prev_y}" x2="{current_x}" y2="{current_y}" stroke="#475569" stroke-width="3" />'
                )
                draw.line((prev_x, prev_y, current_x, current_y), fill="#475569", width=3)
                mermaid_lines.append(f"    S{previous} --> S{index}")

        svg_parts.append("</svg>")
        svg_path.write_text("\n".join(svg_parts), encoding="utf-8")
        mermaid_path.write_text("\n".join(mermaid_lines), encoding="utf-8")
        image.save(png_path)

        return [
            self._register(workflow_run, "svg", svg_path, "image/svg+xml"),
            self._register(workflow_run, "png", png_path, "image/png"),
            self._register(workflow_run, "diagram", mermaid_path, "text/plain"),
        ]

    def _write_terraform(
        self,
        run_dir: Path,
        workflow_run: WorkflowRun,
        project_name: str,
        payload: dict[str, Any],
        *,
        terraform_code_override: str | None = None,
        remediation_report: dict[str, Any] | None = None,
    ) -> Artifact:
        """Generate executable Terraform code from architecture."""
        architecture_dict = payload.get("architecture", {})
        requirements_dict = payload.get("requirements", {})
        
        # Convert dicts to Pydantic models
        architecture = ArchitectureOutput(**architecture_dict)
        requirements = RequirementsExtraction(**requirements_dict)
        target_provider = detect_cloud_provider(architecture, requirements)

        # Use remediated HCL if provided, otherwise generate HCL for target provider
        if terraform_code_override is not None:
            terraform_code = terraform_code_override
        else:
            terraform_code = terraform_generator.generate(
                architecture=architecture,
                requirements=requirements,
                provider=target_provider,
            )

        # Write main.tf
        main_tf_path = run_dir / "main.tf"
        main_tf_path.write_text(terraform_code, encoding="utf-8")

        # Write AWS variables.tf only for AWS configs that don't declare aws_region inline
        if target_provider == "aws" and 'variable "aws_region"' not in terraform_code:
            variables_tf = self._generate_terraform_variables(project_name)
            variables_tf_path = run_dir / "variables.tf"
            variables_tf_path.write_text(variables_tf, encoding="utf-8")
        
        validation_warnings: str | None = None
        if remediation_report:
            final_val = remediation_report.get("final_validation") or {}
            warn_items = list(final_val.get("security_warnings") or [])
            if warn_items:
                validation_warnings = "\n".join(f"- {item}" for item in warn_items)

        # Write README for Terraform
        readme_tf = self._generate_terraform_readme(
            project_name,
            validation_warnings=validation_warnings,
        )
        readme_tf_path = run_dir / "TERRAFORM_README.md"
        readme_tf_path.write_text(readme_tf, encoding="utf-8")
        
        # Register the main Terraform file as the primary artifact
        return self._register(workflow_run, "terraform", main_tf_path, "text/plain")

    def _write_rollback_artifacts(
        self,
        run_dir: Path,
        workflow_run: WorkflowRun,
        *,
        target_tf_path: Path,
    ) -> list[Artifact]:
        target_hcl = target_tf_path.read_text(encoding="utf-8") if target_tf_path.exists() else ""
        prior_hcl: str | None = None
        prior_artifact = self.db.scalar(
            select(Artifact)
            .join(WorkflowRun, Artifact.workflow_run_id == WorkflowRun.id)
            .where(
                WorkflowRun.project_id == workflow_run.project_id,
                WorkflowRun.id != workflow_run.id,
                Artifact.artifact_type == "terraform",
                Artifact.file_name == "main.tf",
            )
            .order_by(Artifact.created_at.desc())
        )
        if prior_artifact and prior_artifact.file_path:
            prior_path = Path(prior_artifact.file_path)
            if prior_path.exists():
                prior_hcl = prior_path.read_text(encoding="utf-8")

        plan = RollbackEngine.generate_recovery_plan(target_hcl, previous_tf_code=prior_hcl)
        rollback_tf_path = run_dir / "rollback.tf"
        rollback_tf_path.write_text(plan["rollback_tf"], encoding="utf-8")
        rollback_sh_path = run_dir / "rollback.sh"
        rollback_sh_path.write_text(plan["rollback_sh"], encoding="utf-8")
        return [
            self._register(workflow_run, "rollback_tf", rollback_tf_path, "text/plain"),
            self._register(workflow_run, "rollback_sh", rollback_sh_path, "text/x-shellscript"),
        ]

    def _write_gitops_artifacts(
        self,
        run_dir: Path,
        workflow_run: WorkflowRun,
        *,
        project_name: str,
        payload: dict[str, Any],
    ) -> list[Artifact]:
        arch = payload.get("architecture") or {}
        services = arch.get("services") or []
        datastores = arch.get("datastores") or []

        argocd_yaml = GitOpsGenerator.generate_argocd_app(project_name)
        k8s_yaml = GitOpsGenerator.generate_k8s_bundle(project_name, services, datastores)
        compose_yaml = GitOpsGenerator.generate_docker_compose(project_name, services, datastores)

        argocd_path = run_dir / "argocd-app.yaml"
        k8s_path = run_dir / "k8s-manifests.yaml"
        compose_path = run_dir / "docker-compose.deploy.yml"
        manifest_path = run_dir / "metis.manifest.json"

        argocd_path.write_text(argocd_yaml, encoding="utf-8")
        k8s_path.write_text(k8s_yaml, encoding="utf-8")
        compose_path.write_text(compose_yaml, encoding="utf-8")

        metis_manifest = MetisExportEngine.generate_metis_manifest(
            project_id=workflow_run.project_id,
            project_name=project_name,
            brief=str((payload.get("requirements") or {}).get("functional_requirements") or ""),
            artifacts=[
                {"filename": "main.tf"},
                {"filename": "rollback.tf"},
                {"filename": "k8s-manifests.yaml"},
                {"filename": "argocd-app.yaml"},
            ],
            adrs=list((payload.get("adrs") or []) if isinstance(payload.get("adrs"), list) else []),
        )
        manifest_path.write_text(json.dumps(metis_manifest, indent=2), encoding="utf-8")

        return [
            self._register(workflow_run, "gitops_argocd", argocd_path, "application/x-yaml"),
            self._register(workflow_run, "gitops_k8s", k8s_path, "application/x-yaml"),
            self._register(workflow_run, "docker_compose", compose_path, "application/x-yaml"),
            self._register(workflow_run, "metis_manifest", manifest_path, "application/json"),
        ]

    def _generate_terraform_variables(self, project_name: str) -> str:
        return f"""# Terraform Variables for {project_name}

variable "aws_region" {{
  description = "AWS region for deployment"
  type        = string
  default     = "us-east-1"

  validation {{
    condition     = can(regex("^us-", var.aws_region))
    error_message = "The aws_region must be a valid AWS region starting with 'us-'."
  }}
}}

variable "environment" {{
  description = "Environment name (dev, staging, production)"
  type        = string
  default     = "production"

  validation {{
    condition     = contains(["dev", "staging", "production"], var.environment)
    error_message = "The environment must be one of: dev, staging, production."
  }}
}}

variable "project_name" {{
  description = "Project name used for resource naming"
  type        = string
  default     = "{project_name}"

  validation {{
    condition     = can(regex("^[a-z0-9-]+$", var.project_name))
    error_message = "The project_name must contain only lowercase letters, numbers, and hyphens."
  }}
}}
"""

    def _generate_terraform_readme(self, project_name: str, validation_warnings: str | None = None, remediation_suggestions: dict | None = None) -> str:
        readme_tf = f"""# Terraform Deployment for {project_name}

This directory contains Terraform configuration to deploy the architecture designed by Metis.

## Prerequisites

- Terraform >= 1.0
- AWS CLI configured with appropriate credentials
- AWS account with permissions to create:
  - VPC and networking resources
  - ECS clusters and services
  - RDS databases
  - ElastiCache clusters
  - Load balancers
  - Security groups

## Quick Start

1. Initialize Terraform:
   ```bash
   terraform init
   ```

2. Review the plan:
   ```bash
   terraform plan -var="project_name={project_name}"
   ```

3. Deploy the infrastructure:
   ```bash
   terraform apply -var="project_name={project_name}"
   ```

4. Get the outputs:
   ```bash
   terraform output
   ```

## Variables

- `aws_region`: AWS region for deployment (default: us-east-1)
- `environment`: Environment name (default: production)
- `project_name`: Project name for resource naming (default: {project_name})

## Outputs

- `load_balancer_url`: URL of the load balancer
- `vpc_id`: ID of the VPC
- `database_endpoint`: Endpoint of the database
- `ecs_cluster_id`: ID of the ECS cluster

## Cleanup

To destroy all resources:
```bash
terraform destroy -var="project_name={project_name}"
```

## Notes

- This Terraform code was automatically generated by Metis based on the architecture design
- Review and customize the configuration before deploying to production
- Ensure proper IAM permissions and security group rules for your use case
- Consider adding monitoring, logging, and alerting resources
"""

        if validation_warnings:
            readme_tf += f"""
## Validation Warnings

The following issues were detected during automated validation:

{validation_warnings}

**Please review these issues before deploying.**
"""

        if remediation_suggestions and remediation_suggestions.get("has_remediations"):
            readme_tf += f"""
## Auto-Remediation Suggestions

Metis identified {len(remediation_suggestions['remediations'])} issue(s) that can be automatically fixed:

"""
            for remediation in remediation_suggestions["remediations"]:
                readme_tf += f"- **{remediation['issue']}**: {remediation['suggestion']}\n"

            readme_tf += """
To apply these fixes, use the remediation API endpoint or manually update the Terraform code.
"""

        return readme_tf


def build_payload(
    requirements: RequirementsExtraction,
    architecture: ArchitectureOutput,
    risks: RiskOutput,
    compliance: ComplianceOutput,
    delivery: DeliveryPlanOutput,
    cost_modeling: CostModelingOutput | None = None,
    boardroom_debate: BoardroomDebateOutput | None = None,
    terraform_remediation: dict[str, Any] | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "requirements": requirements.model_dump(),
        "architecture": architecture.model_dump(),
        "risks": risks.model_dump(),
        "compliance": compliance.model_dump(),
        "delivery": delivery.model_dump(),
    }
    if cost_modeling is not None:
        payload["cost_modeling"] = cost_modeling.model_dump()
    if boardroom_debate is not None:
        payload["boardroom_debate"] = boardroom_debate.model_dump()
    if terraform_remediation is not None:
        payload["terraform_remediation"] = terraform_remediation
    return payload
