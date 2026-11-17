import hashlib
import hmac
import json
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.api.deps import get_current_user
from app.api.routes import pricing as pricing_routes
from app.api.routes.organizations import export_my_organization_data
from app.core.config import settings
from app.db import session as db_session
from app.db.session import get_db
from app.main import app
from app.models.entities import (
    AuditEvent,
    Organization,
    Project,
    SubscriptionTier,
    User,
    UserRole,
)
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
    monkeypatch.setattr(settings, "upi_vpa", None)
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


def test_direct_upi_qr_utr_submission_replay_protection_and_platform_admin_approval(db, monkeypatch):
    customer_org = Organization(name="UPI Customer Org", subscription_tier=SubscriptionTier.STARTER)
    platform_org = Organization(name="Platform Ops Org", subscription_tier=SubscriptionTier.ENTERPRISE)
    db.add_all([customer_org, platform_org])
    db.flush()

    customer = User(
        organization_id=customer_org.id,
        email="buyer@upi-customer.test",
        full_name="UPI Customer",
        role=UserRole.ADMIN,
        hashed_password=hash_password("StrongPassword123!"),
    )
    platform_admin = User(
        organization_id=platform_org.id,
        email="owner@metis-platform.test",
        full_name="Platform Owner",
        role=UserRole.ADMIN,
        hashed_password=hash_password("StrongPassword123!"),
    )
    db.add_all([customer, platform_admin])
    db.commit()

    synthetic_vpa = "merchant@testbank"
    monkeypatch.setattr(settings, "lemonsqueezy_api_key", None)
    monkeypatch.setattr(settings, "lemonsqueezy_store_id", None)
    monkeypatch.setattr(settings, "lemonsqueezy_pro_variant_id", None)
    monkeypatch.setattr(settings, "lemonsqueezy_team_variant_id", None)
    monkeypatch.setattr(settings, "upi_vpa", synthetic_vpa)
    monkeypatch.setattr(settings, "upi_merchant_name", "Metis Cloud")
    monkeypatch.setattr(settings, "platform_admin_emails", ["owner@metis-platform.test"])

    app.dependency_overrides[get_db] = lambda: db
    try:
        with TestClient(app) as client:
            # 1. Unauthenticated requests must be rejected (no public VPA exposure)
            assert client.get("/pricing/upi/session?tier=pro").status_code == 401
            assert client.get("/admin/upi-requests").status_code == 401

            # 2. Authenticated customer receives masked VPA + dynamically rendered SVG QR
            app.dependency_overrides[get_current_user] = lambda: customer
            session_resp = client.get("/pricing/checkout?tier=pro")
            assert session_resp.status_code == 200
            session_data = session_resp.json()
            assert session_data["mode"] == "upi"
            assert session_data["configured"] is True
            assert session_data["amount_inr"] == 665
            assert session_data["payee_masked"] == "me***@testbank"
            assert session_data["qr_data_url"].startswith("data:image/svg+xml;base64,")

            # 3. Malformed UTR is rejected
            bad_utr = client.post(
                "/pricing/upi/submit-utr",
                json={"tier": "pro", "utr": "123"},
            )
            assert bad_utr.status_code in (400, 422)

            # 4. Valid UTR creates a pending verification without upgrading org tier
            sub_resp = client.post(
                "/pricing/upi/submit-utr",
                json={"tier": "pro", "utr": "432198765432", "tx_ref": session_data["tx_ref"]},
            )
            assert sub_resp.status_code == 200
            request_id = sub_resp.json()["request_id"]
            assert sub_resp.json()["status"] == "pending"

            db.refresh(customer_org)
            assert customer_org.subscription_tier == SubscriptionTier.STARTER

            # 5. Replay of same UTR across requests is blocked (409)
            replay_resp = client.post(
                "/pricing/upi/submit-utr",
                json={"tier": "team", "utr": "432198765432"},
            )
            assert replay_resp.status_code == 409

            # 6. Org admin cannot self-approve on /admin/upi-requests (403)
            assert client.get("/admin/upi-requests").status_code == 403
            assert (
                client.post(
                    f"/admin/upi-requests/{request_id}/decision",
                    json={"decision": "approve"},
                ).status_code
                == 403
            )

            # 7. Platform Admin lists & approves -> tier upgrades cleanly + VPA never stored in AuditEvent
            app.dependency_overrides[get_current_user] = lambda: platform_admin
            pending_list = client.get("/admin/upi-requests?status=pending")
            assert pending_list.status_code == 200
            assert len(pending_list.json()["requests"]) == 1
            assert pending_list.json()["requests"][0]["utr"] == "432198765432"

            approve_resp = client.post(
                f"/admin/upi-requests/{request_id}/decision",
                json={"decision": "approve", "notes": "Matched bank credit alert"},
            )
            assert approve_resp.status_code == 200
            assert approve_resp.json()["status"] == "approved"

            db.refresh(customer_org)
            assert customer_org.subscription_tier == SubscriptionTier.PRO

            # Double approval blocked (409)
            double_approve = client.post(
                f"/admin/upi-requests/{request_id}/decision",
                json={"decision": "approve"},
            )
            assert double_approve.status_code == 409

            # Audit log never stores raw UPI VPA
            events = db.scalars(select(AuditEvent)).all()
            assert all(synthetic_vpa not in json.dumps(ev.metadata_json or {}) for ev in events)
    finally:
        app.dependency_overrides.clear()


def test_init_db_falls_back_to_sqlite_on_unreachable_postgres(monkeypatch):
    original_url = settings.database_url
    original_db_url = db_session.db_url
    original_engine = db_session.engine

    try:
        assert (
            db_session.normalize_db_url("postgres://u:p@dpg-expired-host/metis")
            == "postgresql+psycopg://u:p@dpg-expired-host/metis"
        )
        assert (
            db_session.normalize_db_url("postgresql://u:p@dpg-expired-host/metis")
            == "postgresql+psycopg://u:p@dpg-expired-host/metis"
        )

        monkeypatch.setattr(
            settings,
            "database_url",
            "postgres://metis:secret@dpg-expired-render-host-invalid.internal:5432/metis",
        )
        db_session.init_db()

        assert db_session.db_url == db_session.FALLBACK_SQLITE_URL
        assert settings.database_url == db_session.FALLBACK_SQLITE_URL
        assert str(db_session.engine.url) == db_session.FALLBACK_SQLITE_URL

        with db_session.SessionLocal() as fallback_db:
            org = Organization(name="Fallback Org", subscription_tier=SubscriptionTier.STARTER)
            fallback_db.add(org)
            fallback_db.commit()
            assert fallback_db.get(Organization, org.id) is not None
    finally:
        db_session.engine.dispose()
        monkeypatch.setattr(settings, "database_url", original_url)
        db_session.db_url = original_db_url
        db_session.engine = original_engine
        db_session.SessionLocal.configure(bind=original_engine)
        fallback_file = Path("./metis_fallback.db")
        if fallback_file.exists():
            fallback_file.unlink()
