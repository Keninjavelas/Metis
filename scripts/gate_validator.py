import asyncio
import json
import os
import sys
import time
from pathlib import Path
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker, selectinload

# Add the apps/api directory to sys.path
sys.path.append(str(Path(__file__).parent.parent / "apps" / "api"))

from app.db.session import Base
from app.models.entities import Project, WorkflowRun, AgentOutput, Artifact
from app.workflows.orchestrator import execute_workflow
from app.services.artifacts import ArtifactService
from app.schemas.domain import RequirementsExtraction, ArchitectureOutput, RiskOutput, ComplianceOutput, DeliveryPlanOutput

TEST_DB = "sqlite:///./data/gate_test.db"
engine = create_engine(TEST_DB)
SessionLocal = sessionmaker(bind=engine)

def setup_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

async def test_gate_1():
    print("--- Gate 1: Backend Foundation ---")
    db = SessionLocal()
    try:
        # 1.1 Create Project
        p = Project(name="Gate 1", source_text="test")
        db.add(p)
        db.commit()
        print("[OK] Test 1.1: Project created")
        
        # 1.2 Create Workflow Run
        run = WorkflowRun(project_id=p.id, status="running")
        db.add(run)
        db.commit()
        print("[OK] Test 1.2: Workflow run created")
        
        # 1.3 Store Agent Output
        out = AgentOutput(workflow_run_id=run.id, agent_name="reqs", json_output={"test": 1})
        db.add(out)
        db.commit()
        print("[OK] Test 1.3: Agent output stored")
        
        # 1.4 Store Artifact
        art = Artifact(workflow_run_id=run.id, artifact_type="test", file_name="f.txt", file_path="/tmp/f.txt", content_type="text/plain")
        db.add(art)
        db.commit()
        print("[OK] Test 1.4: Artifact metadata stored")
    finally:
        db.close()

async def test_gate_2_and_5():
    print("\n--- Gate 2 & 5: Workflow & Traceability ---")
    db = SessionLocal()
    try:
        p = Project(name="Gate 2", source_text="Build a payments platform")
        db.add(p)
        db.commit()
        
        # Test 2.1: Sequential Execution
        print("Executing workflow (Gate 2.1)...")
        run = await execute_workflow(db=db, project=p)
        assert run.status == "completed"
        assert len(run.agent_outputs) == 5
        print("[OK] Test 2.1: Sequential execution completed")
        
        # Test 5.1, 5.2, 5.3: Traceability
        print("Checking traceability (Gate 5)...")
        for out in run.agent_outputs:
            text = json.dumps(out.json_output)
            if out.agent_name in ("architecture", "risks", "delivery"):
                assert "[Trace: " in text
        print("[OK] Gate 5: Traceability tags found in outputs")
        
    finally:
        db.close()

async def test_gate_6():
    print("\n--- Gate 6: Artifact Generation ---")
    db = SessionLocal()
    try:
        p = Project(name="Gate 6", source_text="test")
        run = WorkflowRun(project_id=p.id)
        db.add(p); db.add(run); db.commit()
        
        payload = {
            "requirements": RequirementsExtraction(functional_requirements=["F1"], non_functional_requirements=[], constraints=[], assumptions=[], stakeholders=[]).model_dump(),
            "architecture": ArchitectureOutput(services=[], datastores=[], apis=[], deployment_model="cloud", scaling_strategy="auto").model_dump(),
            "risks": RiskOutput(risks=[]).model_dump(),
            "compliance": ComplianceOutput(frameworks=[]).model_dump(),
            "delivery": DeliveryPlanOutput(epics=[], stories=[], tasks=[]).model_dump()
        }
        
        service = ArtifactService(db)
        artifacts = service.generate_all(workflow_run=run, project_name=p.name, payload=payload)
        
        expected_types = {"json", "docx", "pdf", "pptx", "svg", "png", "bundle"}
        found_types = {a.artifact_type for a in artifacts}
        assert expected_types.issubset(found_types)
        print(f"[OK] Gate 6: All {len(artifacts)} artifacts generated including bundle")
        
        for a in artifacts:
            assert os.path.exists(a.file_path)
            assert os.path.getsize(a.file_path) > 0
        print("[OK] Gate 6: All files exist and are non-empty")
        
    finally:
        db.close()

async def main():
    setup_db()
    await test_gate_1()
    await test_gate_2_and_5()
    await test_gate_6()
    print("\nALL GATES PASSED (Simplified Validator)")

if __name__ == "__main__":
    asyncio.run(main())
