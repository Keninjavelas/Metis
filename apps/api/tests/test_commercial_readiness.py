import hashlib
import hmac
import json

from fastapi.testclient import TestClient

from app.api.routes.organizations import export_my_organization_data
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.models.entities import Organization, Project, SubscriptionTier, User, UserRole
from app.services.auth import hash_password


def test_organization_gdpr_export_rbac_and_redaction(db):
    org = Organization(name="Global Export Corp", subscription_tier=SubscriptionTier.PRO)
    db.add(org)
    db.flush()

    admin = User(
        organization_id=org.id,
        email="admin@global-export.test",
        full_name="Global Admin",
        role=UserRole.ADMIN,
        hashed_password=hash_password("StrongPassword123!"),
    )
    viewer = User(
        organization_id=org.id,
        email="viewer@global-export.test",
        full_name="Global Viewer",
        role=UserRole.VIEWER,
        hashed_password=hash_password("StrongPassword123!"),
    )
    project = Project(
        organization_id=org.id,
        name="Multi-Region API",
        description="Global edge API",
        source_text="Deploy multi-region API on AWS with SOC2",
        frameworks=["SOC2"],
    )
    db.add_all([admin, viewer, project])
    db.commit()

    # Non-admins must be rejected
    try:
        export_my_organization_data(db=db, current_user=viewer)
        assert False, "Expected HTTPException 403 for non-admin"
    except Exception as exc:
        assert getattr(exc, "status_code", None) == 403

    payload = export_my_organization_data(db=db, current_user=admin)
    assert payload["organization"]["id"] == org.id
    assert len(payload["projects"]) == 1
    assert payload["projects"][0]["name"] == "Multi-Region API"
    serialized = json.dumps(payload)
    assert "hashed_password" not in serialized
    assert admin.hashed_password not in serialized


def test_lemonsqueezy_webhook_downgrades_on_subscription_expired(db, monkeypatch):
    org = Organization(name="Global Billing Org", subscription_tier=SubscriptionTier.PRO)
    db.add(org)
    db.commit()
    db.refresh(org)

    secret = "test-webhook-secret-value"
    monkeypatch.setattr(settings, "lemonsqueezy_webhook_secret", secret)
    monkeypatch.setattr(settings, "lemonsqueezy_pro_variant_id", "2290546")

    app.dependency_overrides[get_db] = lambda: db
    try:
        with TestClient(app) as client:
            body = json.dumps(
                {
                    "meta": {
                        "event_name": "subscription_expired",
                        "custom_data": {"organization_id": org.id, "tier": "pro"},
                    },
                    "data": {
                        "attributes": {
                            "variant_id": "2290546",
                            "status": "expired",
                            "user_email": "buyer@global.example",
                        }
                    },
                }
            ).encode("utf-8")
            sig = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()

            resp = client.post(
                "/webhooks/lemonsqueezy",
                content=body,
                headers={"X-Signature": sig, "Content-Type": "application/json"},
            )
            assert resp.status_code == 200
            assert resp.json()["status"] == "ok"
            assert resp.json()["event"] == "subscription_expired"

            db.refresh(org)
            assert org.subscription_tier == SubscriptionTier.STARTER
    finally:
        app.dependency_overrides.clear()
