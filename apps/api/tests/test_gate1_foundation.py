import pytest
from app.models.entities import Project, WorkflowRun, AgentOutput, Artifact

def test_1_1_create_project(db, org):
    """Test 1.1: Project row created, ID assigned, Timestamp assigned"""
    project = Project(
        name="Test Project",
        description="Test Description",
        source_text="Test Requirements",
        frameworks=["PCI DSS"],
        organization_id=org.id,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    
    assert project.id is not None
    assert project.name == "Test Project"
    assert project.created_at is not None
    
    # Verify exists in DB
    queried = db.query(Project).filter(Project.id == project.id).first()
    assert queried is not None

def test_1_2_create_workflow_run(db, org):
    """Test 1.2: WorkflowRun linked to Project, Status = running (pending)"""
    project = Project(name="P1", source_text="T1", organization_id=org.id)
    db.add(project)
    db.commit()
    
    run = WorkflowRun(project_id=project.id, status="running")
    db.add(run)
    db.commit()
    db.refresh(run)
    
    assert run.project_id == project.id
    assert run.status == "running"
    assert run.id is not None

def test_1_3_store_agent_output(db, org):
    """Test 1.3: Requirements JSON stored"""
    project = Project(name="P2", source_text="T2", organization_id=org.id)
    db.add(project)
    db.commit()
    
    run = WorkflowRun(project_id=project.id)
    db.add(run)
    db.commit()
    
    output = AgentOutput(
        workflow_run_id=run.id,
        agent_name="requirements",
        json_output={"functional": ["Req 1"]}
    )
    db.add(output)
    db.commit()
    db.refresh(output)
    
    assert output.json_output == {"functional": ["Req 1"]}
    
    # Retrieval
    queried = db.query(AgentOutput).filter(AgentOutput.id == output.id).first()
    assert queried.json_output["functional"][0] == "Req 1"

def test_1_4_store_artifacts(db, org):
    """Test 1.4: Artifact metadata row created"""
    project = Project(name="P3", source_text="T3", organization_id=org.id)
    db.add(project)
    db.commit()
    
    run = WorkflowRun(project_id=project.id)
    db.add(run)
    db.commit()
    
    artifact = Artifact(
        workflow_run_id=run.id,
        artifact_type="pdf",
        file_name="report.pdf",
        file_path="/tmp/report.pdf",
        content_type="application/pdf"
    )
    db.add(artifact)
    db.commit()
    db.refresh(artifact)
    
    assert artifact.workflow_run_id == run.id
    assert artifact.file_name == "report.pdf"
    assert artifact.file_path == "/tmp/report.pdf"
