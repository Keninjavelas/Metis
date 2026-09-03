import uuid
import json
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import Organization, User, UserRole, SubscriptionTier


def create_test_user(db, org, role=UserRole.ADMIN):
    unique_email = f"billing_user_{uuid.uuid4().hex[:8]}@test.com"
    user = User(
        email=unique_email,
        full_name="Billing Test User",
        role=role,
        organization_id=org.id,
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def test_create_checkout_session(db, org):
    user = create_test_user(db, org, UserRole.ADMIN)
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    response = client.get("/api/pricing/checkout?tier=pro")
    assert response.status_code == 200
    data = response.json()
    assert "checkout_url" in data
    assert data["tier"] == "pro"

    app.dependency_overrides.clear()


def test_lemonsqueezy_webhook_upgrade(db, org):
    user = create_test_user(db, org, UserRole.ADMIN)
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    webhook_payload = {
        "meta": {
            "event_name": "order_created",
            "custom_data": {
                "organization_id": org.id,
                "tier": "team",
            },
        },
        "data": {
            "attributes": {
                "customer_email": user.email,
                "variant_id": "variant_team_49",
            }
        },
    }

    response = client.post("/api/webhooks/lemonsqueezy", json=webhook_payload)
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

    db.refresh(org)
    assert org.subscription_tier == SubscriptionTier.TEAM

    app.dependency_overrides.clear()
