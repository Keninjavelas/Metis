from fastapi.testclient import TestClient

from app.db.session import get_db
from app.main import app


def test_demo_scenarios_and_guide_flow(db):
    def _override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = _override_get_db
    client = TestClient(app)

    try:
        scenarios_response = client.get("/demo/scenarios")
        assert scenarios_response.status_code == 200
        scenarios = scenarios_response.json()
        assert scenarios

        scenario_id = scenarios[0]["id"]
        guide_response = client.post(
            f"/demo/scenarios/{scenario_id}/guide/ask",
            json={"question": "Explain this demo scenario"},
        )
        assert guide_response.status_code == 200
        guide_payload = guide_response.json()
        assert guide_payload["title"]
        assert guide_payload["answer"]
        assert guide_payload["citations"]

        project_response = client.post(f"/demo/scenarios/{scenario_id}/projects")
        assert project_response.status_code == 201
        project = project_response.json()
        assert project["is_demo"] is True
        assert project["workflow_runs"]
    finally:
        app.dependency_overrides.clear()
