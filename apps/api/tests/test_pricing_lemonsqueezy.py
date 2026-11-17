import hashlib
import hmac
import io
import json
import uuid

from fastapi.testclient import TestClient

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.models.entities import SubscriptionTier, User, UserRole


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


def _override(db, user):
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_db] = lambda: db


def _sign(body: bytes, secret: str) -> str:
    return hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()


def test_checkout_requires_configuration(db, org, monkeypatch):
    user = create_test_user(db, org, UserRole.ADMIN)
    _override(db, user)
    client = TestClient(app)

    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "upi_vpa", None)
    monkeypatch.setattr(settings, "lemonsqueezy_api_key", None)
    monkeypatch.setattr(settings, "lemonsqueezy_store_id", None)
    monkeypatch.setattr(settings, "lemonsqueezy_pro_variant_id", None)
    monkeypatch.setattr(settings, "lemonsqueezy_team_variant_id", None)

    for path in ("/pricing/checkout?tier=pro", "/api/pricing/checkout?tier=pro"):
        assert client.get(path).status_code == 503

    app.dependency_overrides.clear()


def test_checkout_rejects_enterprise_and_unknown_tiers(db, org):
    user = create_test_user(db, org, UserRole.ADMIN)
    _override(db, user)
    client = TestClient(app)

    assert client.get("/api/pricing/checkout?tier=enterprise").status_code == 400
    assert client.get("/api/pricing/checkout?tier=platinum").status_code == 400

    app.dependency_overrides.clear()


def test_checkout_returns_lemon_squeezy_url(db, org, monkeypatch):
    user = create_test_user(db, org, UserRole.ADMIN)
    _override(db, user)
    client = TestClient(app)

    monkeypatch.setattr(settings, "lemonsqueezy_api_key", "test-key")
    monkeypatch.setattr(settings, "lemonsqueezy_store_id", "store-1")
    monkeypatch.setattr(settings, "lemonsqueezy_pro_variant_id", "variant-pro")
    monkeypatch.setattr(settings, "lemonsqueezy_team_variant_id", "variant-team")
    monkeypatch.setattr(settings, "frontend_url", "https://metis.example")

    upstream = {"data": {"attributes": {"url": "https://checkout.example/pro"}}}
    captured = {}

    def fake_urlopen(request, timeout=10):
        captured["body"] = json.loads(request.data.decode("utf-8"))
        return io.BytesIO(json.dumps(upstream).encode("utf-8"))

    monkeypatch.setattr("app.api.routes.pricing.urllib.request.urlopen", fake_urlopen)

    response = client.get("/api/pricing/checkout?tier=pro")
    assert response.status_code == 200
    assert response.json()["checkout_url"] == "https://checkout.example/pro"

    attributes = captured["body"]["data"]["attributes"]
    assert attributes["product_options"]["redirect_url"] == (
        "https://metis.example/settings/billing?checkout=success"
    )
    assert attributes["checkout_data"]["custom"]["organization_id"] == org.id
    assert attributes["checkout_data"]["custom"]["tier"] == "pro"
    assert captured["body"]["data"]["relationships"]["variant"]["data"]["id"] == "variant-pro"

    app.dependency_overrides.clear()


def test_webhook_requires_secret(db, org, monkeypatch):
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    monkeypatch.setattr(settings, "lemonsqueezy_webhook_secret", None)

    response = client.post("/api/webhooks/lemonsqueezy", json={})
    assert response.status_code == 503

    app.dependency_overrides.clear()


def test_webhook_rejects_missing_or_invalid_signature(db, org, monkeypatch):
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    monkeypatch.setattr(settings, "lemonsqueezy_webhook_secret", "whsec_test")
    body = json.dumps({"meta": {"event_name": "order_created"}}).encode("utf-8")

    missing = client.post(
        "/webhooks/lemonsqueezy",
        content=body,
        headers={"Content-Type": "application/json"},
    )
    assert missing.status_code == 401

    invalid = client.post(
        "/api/webhooks/lemonsqueezy",
        content=body,
        headers={"Content-Type": "application/json", "X-Signature": "deadbeef"},
    )
    assert invalid.status_code == 400

    app.dependency_overrides.clear()


def test_signed_webhook_upgrades_and_expires(db, org, monkeypatch):
    user = create_test_user(db, org, UserRole.ADMIN)
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    monkeypatch.setattr(settings, "lemonsqueezy_webhook_secret", "whsec_test")

    payload = {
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
    body = json.dumps(payload).encode("utf-8")
    response = client.post(
        "/api/webhooks/lemonsqueezy",
        content=body,
        headers={"Content-Type": "application/json", "X-Signature": _sign(body, "whsec_test")},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

    db.refresh(org)
    assert org.subscription_tier == SubscriptionTier.TEAM

    expired = {
        "meta": {"event_name": "subscription_expired", "custom_data": {"organization_id": org.id}},
        "data": {"attributes": {"customer_email": user.email}},
    }
    expired_body = json.dumps(expired).encode("utf-8")
    response = client.post(
        "/api/webhooks/lemonsqueezy",
        content=expired_body,
        headers={"Content-Type": "application/json", "X-Signature": _sign(expired_body, "whsec_test")},
    )
    assert response.status_code == 200

    db.refresh(org)
    assert org.subscription_tier == SubscriptionTier.STARTER

    app.dependency_overrides.clear()


def _post_webhook(client, payload, secret="whsec_test"):
    body = json.dumps(payload).encode("utf-8")
    return client.post(
        "/api/webhooks/lemonsqueezy",
        content=body,
        headers={"Content-Type": "application/json", "X-Signature": _sign(body, secret)},
    )


def test_webhook_prefers_live_variant_over_stale_custom_data(db, org, monkeypatch):
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    monkeypatch.setattr(settings, "lemonsqueezy_webhook_secret", "whsec_test")
    monkeypatch.setattr(settings, "lemonsqueezy_pro_variant_id", "variant-pro")
    monkeypatch.setattr(settings, "lemonsqueezy_team_variant_id", "variant-team")

    payload = {
        "meta": {
            "event_name": "subscription_updated",
            "custom_data": {"organization_id": org.id, "tier": "pro"},
        },
        "data": {"attributes": {"status": "active", "variant_id": "variant-team"}},
    }
    assert _post_webhook(client, payload).status_code == 200

    db.refresh(org)
    assert org.subscription_tier == SubscriptionTier.TEAM

    app.dependency_overrides.clear()


def test_webhook_paused_downgrades_and_unpaused_restores(db, org, monkeypatch):
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    monkeypatch.setattr(settings, "lemonsqueezy_webhook_secret", "whsec_test")
    monkeypatch.setattr(settings, "lemonsqueezy_pro_variant_id", "variant-pro")
    monkeypatch.setattr(settings, "lemonsqueezy_team_variant_id", "variant-team")

    org.subscription_tier = SubscriptionTier.TEAM
    db.commit()

    paused = {
        "meta": {
            "event_name": "subscription_paused",
            "custom_data": {"organization_id": org.id, "tier": "team"},
        },
        "data": {"attributes": {"status": "paused", "variant_id": "variant-team"}},
    }
    assert _post_webhook(client, paused).status_code == 200
    db.refresh(org)
    assert org.subscription_tier == SubscriptionTier.STARTER

    unpaused = {
        "meta": {
            "event_name": "subscription_unpaused",
            "custom_data": {"organization_id": org.id},
        },
        "data": {"attributes": {"status": "active", "variant_id": "variant-team"}},
    }
    assert _post_webhook(client, unpaused).status_code == 200
    db.refresh(org)
    assert org.subscription_tier == SubscriptionTier.TEAM

    app.dependency_overrides.clear()


def test_webhook_unpaid_subscription_downgrades(db, org, monkeypatch):
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    monkeypatch.setattr(settings, "lemonsqueezy_webhook_secret", "whsec_test")
    monkeypatch.setattr(settings, "lemonsqueezy_team_variant_id", "variant-team")

    org.subscription_tier = SubscriptionTier.TEAM
    db.commit()

    payload = {
        "meta": {
            "event_name": "subscription_updated",
            "custom_data": {"organization_id": org.id, "tier": "team"},
        },
        "data": {"attributes": {"status": "unpaid", "variant_id": "variant-team"}},
    }
    assert _post_webhook(client, payload).status_code == 200

    db.refresh(org)
    assert org.subscription_tier == SubscriptionTier.STARTER

    app.dependency_overrides.clear()


def test_webhook_maps_order_variant_from_first_order_item(db, org, monkeypatch):
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    monkeypatch.setattr(settings, "lemonsqueezy_webhook_secret", "whsec_test")
    monkeypatch.setattr(settings, "lemonsqueezy_team_variant_id", "variant-team")

    payload = {
        "meta": {
            "event_name": "order_created",
            "custom_data": {"organization_id": org.id},
        },
        "data": {"attributes": {"first_order_item": {"variant_id": "variant-team"}}},
    }
    assert _post_webhook(client, payload).status_code == 200

    db.refresh(org)
    assert org.subscription_tier == SubscriptionTier.TEAM

    app.dependency_overrides.clear()


def test_signed_webhook_ignores_unknown_events(db, org, monkeypatch):
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    monkeypatch.setattr(settings, "lemonsqueezy_webhook_secret", "whsec_test")

    payload = {
        "meta": {"event_name": "subscription_cancelled", "custom_data": {"organization_id": org.id, "tier": "pro"}},
        "data": {"attributes": {}},
    }
    body = json.dumps(payload).encode("utf-8")
    response = client.post(
        "/api/webhooks/lemonsqueezy",
        content=body,
        headers={"Content-Type": "application/json", "X-Signature": _sign(body, "whsec_test")},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "ignored"

    db.refresh(org)
    assert org.subscription_tier == SubscriptionTier.STARTER

    app.dependency_overrides.clear()
