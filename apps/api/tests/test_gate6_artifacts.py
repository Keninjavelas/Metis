import pytest
import os
from pathlib import Path
from app.services.artifacts import ArtifactService, build_payload
from app.models.entities import WorkflowRun, Project
from app.schemas.domain import RequirementsExtraction, ArchitectureOutput, RiskOutput, ComplianceOutput, DeliveryPlanOutput

def test_6_artifacts_generation(db, org):
    """Gate 6: Verify all artifacts (JSON, DOCX, PDF, PPTX, SVG, PNG, ZIP) are generated"""
    project = Project(id="p-6", name="Artifact Test", source_text="test", organization_id=org.id)
    run = WorkflowRun(id="run-6", project_id=project.id)
    db.add(project)
    db.add(run)
    db.commit()
    
    payload = {
        "requirements": RequirementsExtraction(functional_requirements=["F1"], non_functional_requirements=[], constraints=[], assumptions=[], stakeholders=[]).model_dump(),
        "architecture": ArchitectureOutput(
            services=[{"name": "S1", "responsibility": "R1"}],
            datastores=["D1"], apis=["A1"], deployment_model="cloud", scaling_strategy="auto"
        ).model_dump(),
        "risks": RiskOutput(risks=[{"title": "Risk 1", "category": "Security", "severity": "High", "mitigation": "M1"}]).model_dump(),
        "compliance": ComplianceOutput(frameworks=[{"name": "F1", "controls": ["C1"], "gaps": ["G1"], "recommendations": ["R1"]}]).model_dump(),
        "delivery": DeliveryPlanOutput(epics=["E1"], stories=["S1"], tasks=["T1"]).model_dump()
    }
    
    service = ArtifactService(db)
    artifacts = service.generate_all(
        workflow_run=run,
        project_name=project.name,
        payload=payload
    )
    
    # Verify artifact rows
    types = [a.artifact_type for a in artifacts]
    assert "json" in types
    assert "docx" in types
    assert "pdf" in types
    assert "pptx" in types
    assert "svg" in types
    assert "png" in types
    assert "bundle" in types # The ZIP package
    
    # Verify files exist on disk
    for artifact in artifacts:
        path = Path(artifact.file_path)
        assert path.exists()
        assert path.stat().st_size > 0
