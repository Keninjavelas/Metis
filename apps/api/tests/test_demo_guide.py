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
    return TestClient(app), override_get_db


def _seed_user(client: TestClient) -> str:
    """Sign up a user and return a Bearer token."""
    resp = client.post(
        "/auth/signup",
        json={
            "email": "demo_guide_test@metis.local",
            "full_name": "Demo Guide Tester",
            "password": "TestPass123!",
        },
    )
    assert resp.status_code in (200, 201), resp.text
    return resp.json()["access_token"]


def test_demo_scenarios_and_guide_flow():
    client, _ = _make_client()
    try:
        token = _seed_user(client)
        headers = {"Authorization": f"Bearer {token}"}

        scenarios_response = client.get("/demo/scenarios")
        assert scenarios_response.status_code == 200
        scenarios = scenarios_response.json()
        assert scenarios

        scenario_id = scenarios[0]["id"]
        guide_response = client.post(
            f"/demo/scenarios/{scenario_id}/guide/ask",
            json={"question": "Explain this demo scenario"},
            headers=headers,
        )
        assert guide_response.status_code == 200, guide_response.text
        guide_payload = guide_response.json()
        assert guide_payload["title"]
        assert guide_payload["answer"]
        assert guide_payload["citations"]

        project_response = client.post(
            f"/demo/scenarios/{scenario_id}/projects",
            headers=headers,
        )
        assert project_response.status_code == 201, project_response.text
        project = project_response.json()
        assert project["is_demo"] is True
        assert project["workflow_runs"]
    finally:
        app.dependency_overrides.clear()
