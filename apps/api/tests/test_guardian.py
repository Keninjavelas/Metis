import uuid

from fastapi.testclient import TestClient

from app.api.deps import get_current_user
from app.db.session import get_db
from app.main import app
from app.models.entities import GuardianSettings, User, UserRole


def _user(db, org, role=UserRole.ADMIN):
    user = User(
        email=f"guardian_{uuid.uuid4().hex[:8]}@test.com",
        full_name="Guardian Tester",
        role=role,
        organization_id=org.id,
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _client(db, user):
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app)


def test_guardian_settings_persist(db, org):
    user = _user(db, org)
    client = _client(db, user)
    try:
        update = client.post(
            "/api/guardian/settings",
            json={
                "frequency": "weekly",
                "run_time": "03:30",
                "require_approval": False,
                "slack_webhook_url": "",
            },
        )
        assert update.status_code == 200

        stored = db.query(GuardianSettings).filter_by(organization_id=org.id).one()
        assert stored.frequency == "weekly"
        assert stored.run_time == "03:30"
        assert stored.require_approval is False

        fetched = client.get("/api/guardian/settings")
        assert fetched.status_code == 200
        assert fetched.json()["frequency"] == "weekly"
        assert fetched.json()["last_status"] == "Not run yet"
    finally:
        app.dependency_overrides.clear()


def test_guardian_rejects_invalid_settings(db, org):
    user = _user(db, org)
    client = _client(db, user)
    try:
        bad_frequency = client.post(
            "/api/guardian/settings",
            json={"frequency": "hourly", "run_time": "02:00"},
        )
        assert bad_frequency.status_code == 400

        bad_time = client.post(
            "/api/guardian/settings",
            json={"frequency": "daily", "run_time": "25:99"},
        )
        assert bad_time.status_code == 400

        bad_webhook = client.post(
            "/api/guardian/settings",
            json={
                "frequency": "daily",
                "run_time": "02:00",
                "slack_webhook_url": "http://169.254.169.254/latest/meta-data",
            },
        )
        assert bad_webhook.status_code == 400
    finally:
        app.dependency_overrides.clear()


def test_viewer_cannot_read_full_webhook(db, org):
    admin = _user(db, org)
    client = _client(db, admin)
    try:
        client.post(
            "/api/guardian/settings",
            json={
                "frequency": "daily",
                "run_time": "02:00",
                "slack_webhook_url": "https://hooks.slack.com/services/T000/B000/secret",
            },
        )
    finally:
        app.dependency_overrides.clear()

    viewer = _user(db, org, UserRole.VIEWER)
    client = _client(db, viewer)
    try:
        response = client.get("/api/guardian/settings")
        assert response.status_code == 200
        assert response.json()["slack_webhook_url"] == ""
        assert response.json()["slack_configured"] is True
        assert client.post("/api/guardian/run-now").status_code == 403
    finally:
        app.dependency_overrides.clear()


def test_run_now_scopes_scan_to_organization(db, org, monkeypatch):
    calls = []

    class FakeOrchestrator:
        def run_all_projects(self, organization_id=None):
            calls.append(organization_id)

    monkeypatch.setattr(
        "app.api.routes.guardian.build_orchestrator", lambda _db: FakeOrchestrator()
    )
    user = _user(db, org)
    client = _client(db, user)
    try:
        response = client.post("/api/guardian/run-now")
        assert response.status_code == 200
        assert calls == [org.id]
        assert response.json()["status"] == "Scan completed"
    finally:
        app.dependency_overrides.clear()

    stored = db.query(GuardianSettings).filter_by(organization_id=org.id).one()
    assert stored.last_status == "Scan completed"
    assert stored.last_run_at is not None


def test_run_now_reports_failure_honestly(db, org, monkeypatch):
    class BrokenOrchestrator:
        def run_all_projects(self, organization_id=None):
            raise RuntimeError("scanner unavailable")

    monkeypatch.setattr(
        "app.api.routes.guardian.build_orchestrator", lambda _db: BrokenOrchestrator()
    )
    user = _user(db, org)
    client = _client(db, user)
    try:
        response = client.post("/api/guardian/run-now")
        assert response.status_code == 500
    finally:
        app.dependency_overrides.clear()

    stored = db.query(GuardianSettings).filter_by(organization_id=org.id).one()
    assert stored.last_status == "Scan failed"
