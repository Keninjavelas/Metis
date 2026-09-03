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
            "email": "guide_test@metis.local",
            "full_name": "Guide Tester",
            "password": "TestPass123!",
        },
    )
    assert resp.status_code in (200, 201), resp.text
    return resp.json()["access_token"]


def test_metis_guide_endpoints_ground_responses():
    client = _make_client()
    try:
        token = _get_token(client)
        headers = {"Authorization": f"Bearer {token}"}

        project_response = client.post(
            "/projects",
            data={
                "name": "Guide Test Project",
                "requirements_text": "Build a payments platform with PCI controls, strong uptime, and a partner API.",
                "frameworks": "PCI DSS,SOC2",
            },
            headers=headers,
        )
        assert project_response.status_code == 201, project_response.text
        project = project_response.json()

        run_response = client.post(
            "/workflow-runs",
            json={"project_id": project["id"]},
            headers=headers,
        )
        assert run_response.status_code == 201, run_response.text
        run = run_response.json()

        explain_response = client.post(
            f"/projects/{project['id']}/guide/explain",
            json={
                "topic": "Security Score",
                "prompt": "Explain this score",
                "run_id": run["id"],
            },
            headers=headers,
        )
        assert explain_response.status_code == 200, explain_response.text
        explain_payload = explain_response.json()
        assert "Security Score" in explain_payload["title"]
        assert explain_payload["key_points"]
        assert explain_payload["citations"]

        ask_response = client.post(
            f"/projects/{project['id']}/guide/ask",
            json={
                "question": "What is the biggest deployment risk?",
                "run_id": run["id"],
            },
            headers=headers,
        )
        assert ask_response.status_code == 200, ask_response.text
        ask_payload = ask_response.json()
        assert ask_payload["title"]
        assert ask_payload["answer"]
        assert ask_payload["citations"]
    finally:
        app.dependency_overrides.clear()
