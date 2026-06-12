from __future__ import annotations

import json
import math
import zipfile
from pathlib import Path
from textwrap import wrap
from typing import Any

from docx import Document
from PIL import Image, ImageDraw, ImageFont
from pptx import Presentation
from pptx.util import Inches, Pt
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import Artifact, WorkflowRun
from app.schemas.domain import ArchitectureOutput, ComplianceOutput, DeliveryPlanOutput, RequirementsExtraction, RiskOutput
from app.services.storage import StorageService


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
    ) -> list[Artifact]:
        run_dir = settings.artifact_directory / workflow_run.id
        run_dir.mkdir(parents=True, exist_ok=True)

        artifacts = []
        artifacts.extend(self._write_json_exports(run_dir, workflow_run, payload))
        artifacts.append(self._write_docx(run_dir, workflow_run, project_name, payload))
        artifacts.append(self._write_pptx(run_dir, workflow_run, project_name, payload))
        artifacts.append(self._write_pdf(run_dir, workflow_run, project_name, payload))
        artifacts.extend(self._write_diagrams(run_dir, workflow_run, payload))
        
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
        summary_body.text = payload["architecture"]["deployment_model"]
        for service in payload["architecture"]["services"][:5]:
            paragraph = summary_body.add_paragraph()
            paragraph.text = f"{service['name']}: {service['responsibility']}"
            paragraph.level = 1

        risk_slide = presentation.slides.add_slide(presentation.slide_layouts[1])
        risk_slide.shapes.title.text = "Top Risks"
        risk_body = risk_slide.placeholders[1].text_frame
        risk_body.text = payload["risks"]["risks"][0]["title"]
        for risk in payload["risks"]["risks"][1:4]:
            paragraph = risk_body.add_paragraph()
            paragraph.text = f"{risk['severity']} - {risk['title']}"
            paragraph.level = 1

        roadmap_slide = presentation.slides.add_slide(presentation.slide_layouts[1])
        roadmap_slide.shapes.title.text = "Delivery Roadmap"
        roadmap_body = roadmap_slide.placeholders[1].text_frame
        roadmap_body.text = payload["delivery"]["epics"][0]
        for epic in payload["delivery"]["epics"][1:]:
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
        width, height = letter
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


def build_payload(
    requirements: RequirementsExtraction,
    architecture: ArchitectureOutput,
    risks: RiskOutput,
    compliance: ComplianceOutput,
    delivery: DeliveryPlanOutput,
) -> dict[str, Any]:
    return {
        "requirements": requirements.model_dump(),
        "architecture": architecture.model_dump(),
        "risks": risks.model_dump(),
        "compliance": compliance.model_dump(),
        "delivery": delivery.model_dump(),
    }
