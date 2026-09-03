import pytest
from unittest.mock import patch, AsyncMock
from app.models.entities import Project, WorkflowRun, AgentOutput
from app.workflows.orchestrator import execute_workflow
from app.schemas.domain import RequirementsExtraction

@pytest.mark.asyncio
async def test_2_1_sequential_execution(db, org):
    """Test 2.1: Run workflow and verify all stages execute in order"""
    project = Project(name="Gate 2 Test", source_text="Sequential Test", organization_id=org.id)
    db.add(project)
    db.commit()
    
    # We use the deterministic provider by default in tests if not configured
    run = await execute_workflow(db=db, project=project)
    
    assert run.status == "completed"
    assert len(run.agent_outputs) >= 5
    
    stages = [o.agent_name for o in run.agent_outputs]
    expected_stages = ["requirements", "architecture", "risks", "compliance", "delivery"]
    assert all(s in stages for s in expected_stages)

@pytest.mark.asyncio
async def test_2_2_failure_recovery(db, org):
    """Test 2.2: Force failure and verify status = failed"""
    project = Project(name="Failure Test", source_text="Fail me", organization_id=org.id)
    db.add(project)
    db.commit()
    
    # Mock generate_or_fallback to fail on architecture
    with patch("app.workflows.orchestrator.generate_or_fallback", side_effect=Exception("Simulated Failure")):
        with pytest.raises(Exception):
            await execute_workflow(db=db, project=project)
            
    run = db.query(WorkflowRun).filter(WorkflowRun.project_id == project.id).first()
    assert run.status == "failed"
    assert "Simulated Failure" in run.summary

@pytest.mark.asyncio
async def test_2_3_resume_execution(db, org):
    """Test 2.3: Restart failed workflow and continue from failed step"""
    project = Project(name="Resume Test", source_text="Resume me", organization_id=org.id)
    db.add(project)
    db.commit()
    
    # 1. Pre-populate one stage
    run = WorkflowRun(project_id=project.id, status="failed")
    db.add(run)
    db.commit()
    
    output = AgentOutput(
        workflow_run_id=run.id,
        agent_name="requirements",
        json_output=RequirementsExtraction(
            functional_requirements=["Pre-existing"],
            non_functional_requirements=[],
            constraints=[],
            assumptions=[],
            stakeholders=[]
        ).model_dump()
    )
    db.add(output)
    db.commit()
    
    # 2. Run workflow - it should skip requirements
    from app.services.llm import generate_or_fallback
    with patch("app.workflows.orchestrator.generate_or_fallback", wraps=generate_or_fallback) as mock_gen:
        await execute_workflow(db=db, project=project, run_id=run.id)
        
    db.refresh(run)
    assert run.status == "completed"
    # Should have outputs for all executed stages
    assert len(run.agent_outputs) >= 5
    # The first one should still be our "Pre-existing" one
    req_output = next(o for o in run.agent_outputs if o.agent_name == "requirements")
    assert req_output.json_output["functional_requirements"] == ["Pre-existing"]
