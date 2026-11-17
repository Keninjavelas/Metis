import hashlib
import hmac
import json

from fastapi.testclient import TestClient

from app.api.deps import get_current_user
from app.api.routes import pricing as pricing_routes
from app.api.routes.organizations import export_my_organization_data
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.models.entities import Organization, Project, SubscriptionTier, User, UserRole
from app.services import audit, entitlements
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


def test_sandbox_checkout_portal_and_usage_endpoints(db, monkeypatch):
    org = Organization(name="Portal Test Org", subscription_tier=SubscriptionTier.PRO)
    db.add(org)
    db.flush()

    admin = User(
        organization_id=org.id,
        email="portal-admin@test.local",
        full_name="Portal Admin",
        role=UserRole.ADMIN,
        hashed_password=hash_password("StrongPassword123!"),
    )
    db.add(admin)
    entitlements.increment_usage(db, organization_id=org.id, metric="monte_carlo_runs", amount=3)
    entitlements.increment_usage(db, organization_id=org.id, metric="guardian_scans", amount=2)
    db.commit()

    monkeypatch.setattr(settings, "app_env", "development")
    monkeypatch.setattr(settings, "lemonsqueezy_api_key", None)
    monkeypatch.setattr(settings, "lemonsqueezy_store_id", None)
    monkeypatch.setattr(settings, "lemonsqueezy_pro_variant_id", None)
    monkeypatch.setattr(settings, "lemonsqueezy_team_variant_id", None)

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: admin
    try:
        with TestClient(app) as client:
            checkout_resp = client.get("/pricing/checkout?tier=pro")
            assert checkout_resp.status_code == 200
            assert checkout_resp.json()["mode"] == "sandbox"
            assert "/settings/billing?sandbox_checkout=pro" in checkout_resp.json()["checkout_url"]

            portal_resp = client.get("/subscriptions/portal")
            assert portal_resp.status_code == 200
            portal_body = portal_resp.json()
            assert portal_body["status"] == "sandbox"
            assert portal_body["tier"] == "pro"
            assert len(portal_body["invoices"]) == 1

            pricing_portal_resp = client.get("/pricing/portal")
            assert pricing_portal_resp.status_code == 200
            assert pricing_portal_resp.json()["status"] == "sandbox"

            usage_resp = client.get("/subscriptions/usage")
            assert usage_resp.status_code == 200
            usage = usage_resp.json()
            assert usage["tier"] == "pro"
            assert usage["active_seats"] == 1
            assert usage["max_users"] == 5
            assert usage["monte_carlo_runs_used"] == 3
            assert usage["max_monte_carlo_runs_per_month"] == 250
            assert usage["guardian_scans_used"] == 2
            assert usage["max_guardian_scans_per_month"] == 30

            # Simulate recorded Lemon Squeezy subscription ID + API key -> live portal URL
            audit.record(
                db,
                organization_id=org.id,
                actor=admin,
                action="subscription.updated",
                resource_type="organization",
                resource_id=org.id,
                metadata={"subscription_id": "ls_sub_999", "provider": "lemonsqueezy"},
            )
            db.commit()
            monkeypatch.setattr(settings, "lemonsqueezy_api_key", "ls_test_key")
            monkeypatch.setattr(
                pricing_routes,
                "_fetch_lemonsqueezy_subscription",
                lambda api_key, sub_id: {
                    "data": {
                        "id": sub_id,
                        "attributes": {
                            "urls": {
                                "customer_portal": "https://billing.lemonsqueezy.com/portal/ls_sub_999",
                                "update_payment_method": "https://billing.lemonsqueezy.com/pm/ls_sub_999",
                            }
                        },
                    }
                },
            )
            live_portal = client.get("/subscriptions/portal")
            assert live_portal.status_code == 200
            live_data = live_portal.json()
            assert live_data["status"] == "live"
            assert live_data["portal_url"] == "https://billing.lemonsqueezy.com/portal/ls_sub_999"
            assert live_data["update_payment_method_url"] == "https://billing.lemonsqueezy.com/pm/ls_sub_999"
    finally:
        app.dependency_overrides.clear()
