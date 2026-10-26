from datetime import UTC, datetime
from uuid import uuid4

from fastapi.testclient import TestClient

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.models.entities import (
    Organization,
    Project,
    TelemetryEvent,
    User,
    UserFeedback,
    UserRole,
    WorkflowRun,
)
from app.services.auth import create_ws_ticket, decode_ws_ticket


def _seed_user(db, role: UserRole = UserRole.ADMIN, org: Organization | None = None) -> User:
    if org is None:
        org = Organization(name=f"Security Org {uuid4()}")
        db.add(org)
        db.flush()
    user = User(
        email=f"user-{uuid4()}@security.local",
        full_name="Security User",
        role=role,
        organization_id=org.id,
        hashed_password="unused",
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _client(db, user: User | None = None) -> TestClient:
    app.dependency_overrides[get_db] = lambda: db
    if user is not None:
        app.dependency_overrides[get_current_user] = lambda: user
    return TestClient(app)


def _seed_run(db, org: Organization) -> WorkflowRun:
    project = Project(
        name="Stream Project",
        source_text="Design a streaming service",
        organization_id=org.id,
    )
    db.add(project)
    db.flush()
    run = WorkflowRun(project_id=project.id, version=1, status="completed", started_at=datetime.now(UTC))
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def test_stream_requires_authentication(db):
    owner = _seed_user(db)
    run = _seed_run(db, owner.organization)
    client = _client(db)
    response = client.get(f"/stream/run/{run.id}")
    assert response.status_code == 401
    app.dependency_overrides.clear()


def test_stream_rejects_cross_org_run(db):
    owner = _seed_user(db)
    outsider = _seed_user(db)
    run = _seed_run(db, owner.organization)
    client = _client(db, outsider)
    response = client.get(f"/stream/run/{run.id}")
    assert response.status_code == 404
    app.dependency_overrides.clear()


def test_collab_ticket_requires_authentication(db):
    owner = _seed_user(db)
    project = Project(name="Collab", source_text="x", organization_id=owner.organization.id)
    db.add(project)
    db.commit()
    client = _client(db)
    response = client.post(f"/ws/collab/{project.id}/ticket")
    assert response.status_code == 401
    app.dependency_overrides.clear()


def test_collab_ticket_is_project_scoped(db):
    owner = _seed_user(db)
    project = Project(name="Collab", source_text="x", organization_id=owner.organization.id)
    db.add(project)
    db.commit()
    client = _client(db, owner)

    response = client.post(f"/ws/collab/{project.id}/ticket")
    assert response.status_code == 200
    ticket = response.json()["ticket"]

    claims = decode_ws_ticket(ticket, project_id=project.id)
    assert claims is not None
    assert claims["sub"] == owner.id
    assert decode_ws_ticket(ticket, project_id=str(uuid4())) is None
    app.dependency_overrides.clear()

    outsider = _seed_user(db)
    client = _client(db, outsider)
    assert client.post(f"/ws/collab/{project.id}/ticket").status_code == 404
    app.dependency_overrides.clear()


def test_ws_ticket_cannot_be_used_as_access_token(db):
    owner = _seed_user(db)
    project = Project(name="Collab", source_text="x", organization_id=owner.organization.id)
    db.add(project)
    db.commit()
    ticket = create_ws_ticket(user=owner, project_id=project.id)

    client = _client(db)
    response = client.post(
        "/providers/test",
        headers={"Authorization": f"Bearer {ticket}"},
    )
    assert response.status_code == 401
    app.dependency_overrides.clear()


def test_feedback_list_is_platform_wide_and_allowlist_only(db, monkeypatch):
    owner = _seed_user(db)
    admin_a = _seed_user(db)
    admin_b = _seed_user(db)
    reporter_a = _seed_user(db, role=UserRole.VIEWER, org=db.get(Organization, admin_a.organization_id))
    reporter_b = _seed_user(db, role=UserRole.VIEWER, org=db.get(Organization, admin_b.organization_id))
    db.add(UserFeedback(user_id=reporter_a.id, type="bug", description="org A feedback"))
    db.add(UserFeedback(user_id=reporter_b.id, type="bug", description="org B feedback"))
    db.add(UserFeedback(user_id=None, type="general", description="anonymous feedback"))
    db.commit()

    # An ADMIN of one organization is not an administrator of the platform.
    client = _client(db, admin_a)
    assert client.get("/feedback").status_code == 403
    app.dependency_overrides.clear()

    monkeypatch.setattr(settings, "platform_admin_emails", [owner.email])
    descriptions = [item["description"] for item in _client(db, owner).get("/feedback").json()]
    assert set(descriptions) == {"org A feedback", "org B feedback", "anonymous feedback"}
    app.dependency_overrides.clear()


def test_telemetry_dashboard_is_platform_wide_and_allowlist_only(db, monkeypatch):
    owner = _seed_user(db)
    admin_a = _seed_user(db)
    admin_b = _seed_user(db)
    viewer = _seed_user(db, role=UserRole.VIEWER, org=db.get(Organization, admin_a.organization_id))
    db.add_all(
        [
            TelemetryEvent(event_name="workflow_run", organization_id=admin_a.organization_id),
            TelemetryEvent(event_name="workflow_run", organization_id=admin_a.organization_id),
            TelemetryEvent(event_name="workflow_run", organization_id=admin_b.organization_id),
            TelemetryEvent(event_name="workflow_run", organization_id=None),
        ]
    )
    db.commit()

    client = _client(db, admin_a)
    assert client.get("/telemetry/dashboard").status_code == 403
    app.dependency_overrides.clear()

    client = _client(db, viewer)
    assert client.get("/telemetry/dashboard").status_code == 403
    app.dependency_overrides.clear()

    monkeypatch.setattr(settings, "platform_admin_emails", [owner.email])
    metrics = _client(db, owner).get("/telemetry/dashboard").json()["metrics"]
    assert metrics["workflow_runs"] == 4
    app.dependency_overrides.clear()
