import uuid

from fastapi.testclient import TestClient

from app.api.deps import get_current_user
from app.db.session import get_db
from app.main import app
from app.models.entities import User, UserRole


def _admin(db, org):
    user = User(
        email=f"billing_guard_{uuid.uuid4().hex[:8]}@test.com",
        full_name="Billing Guard",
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


def test_self_service_tier_escalation_routes_are_gone(db, org):
    user = _admin(db, org)
    _override(db, user)
    client = TestClient(app)
    try:
        upgrade = client.post(
            f"/organizations/{org.id}/billing/upgrade",
            json={"tier": "enterprise"},
        )
        assert upgrade.status_code in (404, 405)

        patch = client.patch(
            "/organizations/me/subscription", json="enterprise"
        )
        assert patch.status_code in (404, 405)
    finally:
        app.dependency_overrides.clear()


def test_org_creation_ignores_requested_tier(db, org):
    user = _admin(db, org)
    _override(db, user)
    client = TestClient(app)
    try:
        response = client.post(
            "/organizations",
            json={"name": "Sneaky Org", "subscription_tier": "enterprise"},
        )
        assert response.status_code == 201
        assert response.json()["subscription_tier"] == "starter"
    finally:
        app.dependency_overrides.clear()
