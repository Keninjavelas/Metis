import uuid

from fastapi.testclient import TestClient

from app.api.deps import get_current_user
from app.db.session import get_db
from app.main import app
from app.models.entities import AuditEvent, Organization, Project, User, UserRole

PAYLOAD = {
    "provider": "aws",
    "region": "us-east-1",
    "anonymized_account_hash": "abc123",
    "drift_detected": True,
    "diff": {
        "added": {"aws_instance": [{"id": "i-1"}]},
        "removed": {},
        "modified": {"aws_s3_bucket": [{"id": "b-1"}, {"id": "b-2"}]},
    },
}


def _create_user(db, org):
    user = User(
        email=f"sentinel_{uuid.uuid4().hex[:8]}@test.com",
        full_name="Sentinel User",
        role=UserRole.ADMIN,
        organization_id=org.id,
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _override(db, user):
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_db] = lambda: db


def test_sentinel_requires_authentication(db):
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)
    try:
        response = client.post("/api/v1/sentinel/diff", json=PAYLOAD)
        assert response.status_code == 401
    finally:
        app.dependency_overrides.clear()


def test_sentinel_accepts_and_audits_diff(db, org):
    user = _create_user(db, org)
    _override(db, user)
    client = TestClient(app)
    try:
        response = client.post("/api/v1/sentinel/diff", json=PAYLOAD)
        assert response.status_code == 202
        body = response.json()
        assert body["status"] == "accepted"
        assert body["drift_detected"] is True
        assert body["counts"] == {"added": 1, "removed": 0, "modified": 2}

        event = (
            db.query(AuditEvent)
            .filter(AuditEvent.action == "sentinel.diff_received")
            .order_by(AuditEvent.created_at.desc())
            .first()
        )
        assert event is not None
        assert event.organization_id == org.id
        assert event.metadata_json["counts"] == {"added": 1, "removed": 0, "modified": 2}
    finally:
        app.dependency_overrides.clear()


def test_sentinel_rejects_project_from_another_org(db, org):
    user = _create_user(db, org)
    other_org = Organization(name="Other Org")
    db.add(other_org)
    db.commit()
    db.refresh(other_org)
    foreign_project = Project(
        organization_id=other_org.id,
        name="Foreign",
        description="",
        source_text="",
    )
    db.add(foreign_project)
    db.commit()
    db.refresh(foreign_project)

    _override(db, user)
    client = TestClient(app)
    try:
        response = client.post(
            "/api/v1/sentinel/diff",
            json={**PAYLOAD, "project_id": foreign_project.id},
        )
        assert response.status_code == 404
    finally:
        app.dependency_overrides.clear()
