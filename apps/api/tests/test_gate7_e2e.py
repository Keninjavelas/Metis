import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.db.session import get_db

@pytest.fixture
def override_get_db(db):
    def _override_get_db():
        try:
            yield db
        finally:
            pass
    app.dependency_overrides[get_db] = _override_get_db
    yield
    app.dependency_overrides.clear()

def test_7_e2e_user_flow(db, override_get_db):
    """Gate 7: Verify actual user experience via API"""
    client = TestClient(app)
    
    # 1. Create Project (Test 7.1)
    response = client.post("/projects", data={
        "name": "E2E Project",
        "requirements_text": "Build a payments platform",
        "frameworks": "PCI DSS"
    })
    assert response.status_code == 201
    project = response.json()
    project_id = project["id"]
    
    # 2. Run Workflow (Test 7.2)
    response = client.post("/workflow-runs", json={
        "project_id": project_id
    })
    assert response.status_code == 201
    run = response.json()
    run_id = run["id"]
    assert run["status"] in ("running", "completed")
    
    # 3. View Results (Test 7.3)
    response = client.get(f"/workflow-runs/{run_id}")
    assert response.status_code == 200
    run_data = response.json()
    assert run_data["status"] == "completed"
    assert len(run_data["agent_outputs"]) == 5
    
    # 4. Download Artifacts (Test 7.4)
    artifacts = run_data["artifacts"]
    pdf_artifact = next(a for a in artifacts if a["artifact_type"] == "pdf")
    
    response = client.get(f"/artifacts/{pdf_artifact['id']}/download")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
