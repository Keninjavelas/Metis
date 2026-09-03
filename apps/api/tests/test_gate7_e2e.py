from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.session import Base, get_db
from app.main import app


def _make_client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    return TestClient(app)


def _get_token(client: TestClient) -> str:
    resp = client.post(
        "/auth/signup",
        json={
            "email": "gate7_e2e@metis.local",
            "full_name": "Gate 7 Tester",
            "password": "TestPass123!",
        },
    )
    assert resp.status_code in (200, 201), resp.text
    return resp.json()["access_token"]


def test_7_e2e_user_flow():
    """Gate 7: Verify actual user experience via API"""
    client = _make_client()
    try:
        token = _get_token(client)
        headers = {"Authorization": f"Bearer {token}"}

        # 1. Create Project (Test 7.1)
        response = client.post(
            "/projects",
            data={
                "name": "E2E Project",
                "requirements_text": "Build a payments platform",
                "frameworks": "PCI DSS",
            },
            headers=headers,
        )
        assert response.status_code == 201, response.text
        project = response.json()
        project_id = project["id"]

        # 2. Run Workflow (Test 7.2)
        response = client.post(
            "/workflow-runs",
            json={"project_id": project_id},
            headers=headers,
        )
        assert response.status_code == 201, response.text
        run = response.json()
        run_id = run["id"]
        assert run["status"] in ("running", "completed")

        # 3. View Results (Test 7.3)
        response = client.get(f"/workflow-runs/{run_id}", headers=headers)
        assert response.status_code == 200, response.text
        run_data = response.json()
        assert run_data["status"] == "completed"
        assert len(run_data["agent_outputs"]) >= 5

        # 4. Download Artifacts (Test 7.4)
        artifacts = run_data["artifacts"]
        pdf_artifact = next(a for a in artifacts if a["artifact_type"] == "pdf")

        response = client.get(
            f"/artifacts/{pdf_artifact['id']}/download",
            headers=headers,
        )
        assert response.status_code == 200
        assert response.headers["content-type"] == "application/pdf"
    finally:
        app.dependency_overrides.clear()
