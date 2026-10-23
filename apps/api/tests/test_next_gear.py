from datetime import UTC, datetime
from uuid import uuid4

from fastapi.testclient import TestClient

from app.api.deps import get_current_user, get_optional_current_user
from app.db.session import get_db
from app.main import app
from app.models.entities import Organization, Project, User, UserRole, WorkflowRun


def _seed_admin(db):
    org = Organization(name="Next Gear Org")
    db.add(org)
    db.flush()
    user = User(
        email=f"admin-{uuid4()}@nextgear.local",
        full_name="Next Gear Admin",
        role=UserRole.ADMIN,
        organization_id=org.id,
        hashed_password="unused",
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _client_with_user(db, user):
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: user
    return TestClient(app)


def test_community_plugins(db):
    author = _seed_admin(db)
    approver = _seed_admin(db)
    client = _client_with_user(db, author)

    response = client.get("/api/plugins")
    assert response.status_code == 200
    plugins = response.json()
    assert len(plugins) >= 1

    create_resp = client.post(
        "/api/plugins",
        json={
            "name": "Custom AWS Lambda Connector",
            "category": "AWS",
            "description": "Custom connector pattern",
            "yaml_config": "name: custom-lambda\nversion: 1.0.0",
        },
    )
    assert create_resp.status_code == 201
    plugin_id = create_resp.json()["id"]
    assert create_resp.json()["status"] == "pending"

    # Pending submissions stay private to their author and admins.
    app.dependency_overrides[get_optional_current_user] = lambda: author
    assert client.get(f"/api/plugins/{plugin_id}").status_code == 200
    del app.dependency_overrides[get_optional_current_user]
    anonymous = TestClient(app)
    assert anonymous.get(f"/api/plugins/{plugin_id}").status_code == 404

    own_approval = client.put(f"/api/plugins/{plugin_id}/approve")
    assert own_approval.status_code == 403

    approver_client = _client_with_user(db, approver)
    approve_resp = approver_client.put(f"/api/plugins/{plugin_id}/approve")
    assert approve_resp.status_code == 200
    assert approve_resp.json()["status"] == "approved"

    install_resp = client.get(f"/api/plugins/{plugin_id}/install")
    assert install_resp.status_code == 200
    assert "yaml_config" in install_resp.json()

    app.dependency_overrides.clear()


def test_public_snapshots_and_badges(db):
    user = _seed_admin(db)
    project = Project(
        name="FinTech Payment Snapshot",
        description="Shareable architecture",
        source_text="Design a payments system",
        organization_id=user.organization_id,
        frameworks=["PCI DSS"],
    )
    db.add(project)
    db.flush()
    run = WorkflowRun(
        project_id=project.id,
        version=1,
        status="completed",
        health_score=94,
        security_score=91,
        estimated_monthly_cost=47.0,
        cost_breakdown={"AWS": {"monthly_total": 47.0}},
        started_at=datetime.now(UTC),
        completed_at=datetime.now(UTC),
    )
    db.add(run)
    db.commit()

    client = _client_with_user(db, user)

    create_resp = client.post(f"/api/projects/{project.id}/snapshot")
    assert create_resp.status_code == 200
    slug = create_resp.json()["slug"]

    snap_resp = client.get(f"/api/snapshots/{slug}")
    assert snap_resp.status_code == 200
    assert snap_resp.json()["title"] == "FinTech Payment Snapshot"

    badge_resp = client.get(f"/api/badges/{project.id}/score.svg")
    assert badge_resp.status_code == 200
    assert "image/svg+xml" in badge_resp.headers["content-type"]
    assert "METIS" in badge_resp.text

    app.dependency_overrides.clear()


def test_hackathon_seed_creates_project_and_run(db):
    user = _seed_admin(db)
    client = _client_with_user(db, user)

    response = client.post("/api/hackathon/seed")
    assert response.status_code == 200
    data = response.json()
    assert data["hackathon_mode"] is True
    assert data["project_id"]
    assert data["run_id"]

    project = db.get(Project, data["project_id"])
    run = db.get(WorkflowRun, data["run_id"])
    assert project is not None
    assert run is not None
    assert run.status == "completed"

    app.dependency_overrides.clear()
