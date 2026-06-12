from fastapi.testclient import TestClient

from app.db.session import get_db
from app.main import app


def test_metis_guide_endpoints_ground_responses(db):
    def _override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = _override_get_db
    client = TestClient(app)

    try:
        project_response = client.post(
            "/projects",
            data={
                "name": "Guide Test Project",
                "requirements_text": "Build a payments platform with PCI controls, strong uptime, and a partner API.",
                "frameworks": "PCI DSS,SOC2",
            },
        )
        assert project_response.status_code == 201
        project = project_response.json()

        run_response = client.post("/workflow-runs", json={"project_id": project["id"]})
        assert run_response.status_code == 201
        run = run_response.json()

        explain_response = client.post(
            f"/projects/{project['id']}/guide/explain",
            json={
                "topic": "Security Score",
                "prompt": "Explain this score",
                "run_id": run["id"],
            },
        )
        assert explain_response.status_code == 200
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
        )
        assert ask_response.status_code == 200
        ask_payload = ask_response.json()
        assert ask_payload["title"]
        assert ask_payload["answer"]
        assert ask_payload["citations"]
    finally:
        app.dependency_overrides.clear()
