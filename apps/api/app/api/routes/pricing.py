import hashlib
import hmac
import json
import logging
import urllib.request
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.entities import AuditEvent, Organization, SubscriptionTier, User
from app.services import audit, upi_billing

logger = logging.getLogger(__name__)

router = APIRouter(tags=["pricing", "payments"])
legacy_router = APIRouter(prefix="/api", tags=["pricing", "payments"])


@router.get("/pricing/checkout")
@router.get("/subscriptions/checkout")

def create_checkout_session(
    tier: str = "pro",
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate a Lemon Squeezy checkout URL for the requested subscription tier."""
    normalized_tier = tier.lower().strip()
    if normalized_tier == "enterprise":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Enterprise plans are handled by sales. Contact sales@metis.ai.",
        )
    if normalized_tier not in ("pro", "team"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid subscription tier selected. Must be 'pro' or 'team'.",
        )

    if normalized_tier == "pro":
        variant_id = settings.lemonsqueezy_pro_variant_id
    else:
        variant_id = settings.lemonsqueezy_team_variant_id

    api_key = settings.lemonsqueezy_api_key
    store_id = settings.lemonsqueezy_store_id
    if not (api_key and store_id and variant_id):
        if upi_billing.is_upi_configured():
            return upi_billing.build_upi_session(normalized_tier, current_user)
        if settings.app_env == "production":
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Paid checkout is not configured on this deployment.",
            )
        return {
            "checkout_url": f"/settings/billing?sandbox_checkout={normalized_tier}",
            "tier": normalized_tier,
            "embed": False,
            "mode": "sandbox",
        }

    url = "https://api.lemonsqueezy.com/v1/checkouts"
    payload = {
        "data": {
            "type": "checkouts",
            "attributes": {
                "checkout_data": {
                    "email": current_user.email,
                    "name": current_user.full_name,
                    "custom": {
                        "user_id": current_user.id,
                        "organization_id": current_user.organization_id,
                        "tier": normalized_tier,
                    },
                },
                "product_options": {
                    "redirect_url": f"{settings.frontend_url.rstrip('/')}/settings/billing?checkout=success",
                },
            },
            "relationships": {
                "store": {
                    "data": {
                        "type": "stores",
                        "id": str(store_id),
                    }
                },
                "variant": {
                    "data": {
                        "type": "variants",
                        "id": str(variant_id),
                    }
                },
            },
        }
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Accept": "application/vnd.api+json",
            "Content-Type": "application/vnd.api+json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            result = json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        logger.exception("Lemon Squeezy checkout creation failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not create a checkout session with Lemon Squeezy.",
        )

    checkout_url = (result.get("data") or {}).get("attributes", {}).get("url")
    if not checkout_url:
        logger.error("Lemon Squeezy checkout response did not include a URL.")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Lemon Squeezy did not return a checkout URL.",
        )

    return {"checkout_url": checkout_url, "tier": normalized_tier, "embed": True}


def _tier_for_variant(variant_id: str | None) -> str | None:
    variant = str(variant_id or "")
    if not variant:
        return None
    if settings.lemonsqueezy_team_variant_id and variant == str(settings.lemonsqueezy_team_variant_id):
        return SubscriptionTier.TEAM.value
    if settings.lemonsqueezy_pro_variant_id and variant == str(settings.lemonsqueezy_pro_variant_id):
        return SubscriptionTier.PRO.value
    return None


def _webhook_variant_id(data_attr: dict) -> str:
    variant_id = data_attr.get("variant_id")
    if not variant_id:
        first_item = data_attr.get("first_order_item")
        if isinstance(first_item, dict):
            variant_id = first_item.get("variant_id")
    return str(variant_id or "")


@router.post("/webhooks/lemonsqueezy")
async def lemonsqueezy_webhook(
    request: Request,
    x_signature: str | None = Header(None, alias="X-Signature"),
    db=Depends(get_db),
):
    """Handle Lemon Squeezy payment webhooks (order_created, subscription_created)."""
    raw_body = await request.body()
    webhook_secret = settings.lemonsqueezy_webhook_secret

    if not webhook_secret:
        logger.error("Lemon Squeezy webhook received but the webhook secret is not configured.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Webhook verification is not configured.",
        )

    if not x_signature:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing webhook signature.",
        )

    expected_sig = hmac.new(
        webhook_secret.encode("utf-8"),
        raw_body,
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(expected_sig, x_signature):
        logger.warning("Invalid Lemon Squeezy webhook signature.")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid webhook signature.",
        )

    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON payload.")

    meta = payload.get("meta", {})
    event_name = meta.get("event_name", "")
    custom_data = meta.get("custom_data", {})
    data_attr = payload.get("data", {}).get("attributes", {})

    handled_events = {
        "order_created",
        "subscription_created",
        "subscription_updated",
        "subscription_resumed",
        "subscription_unpaused",
        "subscription_expired",
        "subscription_paused",
    }
    if event_name not in handled_events:
        return {"status": "ignored", "event": event_name}

    org_id = custom_data.get("organization_id")
    variant_id = _webhook_variant_id(data_attr)
    subscription_status = str(data_attr.get("status") or "").lower()

    # Cancelled subscriptions keep access until ends_at, and past_due keeps it
    # during dunning. Expired, paused, and unpaid subscriptions lose paid limits.
    ends_paid_access = event_name in {"subscription_expired", "subscription_paused"} or (
        event_name == "subscription_updated"
        and subscription_status in {"paused", "unpaid", "expired"}
    )
    if ends_paid_access:
        target_tier_str = SubscriptionTier.STARTER.value
    else:
        target_tier_str = _tier_for_variant(variant_id) or custom_data.get("tier")

    if not target_tier_str:
        logger.warning(
            "Lemon Squeezy webhook does not map to a known tier: event=%s variant=%s",
            event_name,
            variant_id,
        )
        return {"status": "ignored", "event": event_name}

    try:
        new_tier = SubscriptionTier(target_tier_str)
    except ValueError:
        logger.warning("Lemon Squeezy webhook supplied an invalid tier: %s", target_tier_str)
        return {"status": "ignored", "event": event_name}

    user_email = data_attr.get("user_email") or data_attr.get("customer_email")

    logger.info(f"Lemon Squeezy Webhook received: event={event_name}, org_id={org_id}, tier={target_tier_str}, email={user_email}")

    # Find organization by ID or User Email
    org = None
    if org_id:
        org = db.get(Organization, org_id)
    if not org and user_email:
        user = db.scalar(select(User).where(User.email == user_email))
        if user:
            org = db.get(Organization, user.organization_id)

    if org:
        data_obj = payload.get("data", {})
        subscription_id = (
            str(data_attr.get("subscription_id") or data_obj.get("id") or "").strip() or None
        )
        customer_id = str(data_attr.get("customer_id") or "").strip() or None
        old_tier = org.subscription_tier.value if hasattr(org.subscription_tier, "value") else str(org.subscription_tier)
        if old_tier != new_tier.value or subscription_id:
            org.subscription_tier = new_tier
            audit.record(
                db,
                organization_id=org.id,
                actor=None,
                action="subscription.updated",
                resource_type="organization",
                resource_id=org.id,
                metadata={
                    "old_tier": old_tier,
                    "new_tier": new_tier.value,
                    "event_name": event_name,
                    "provider": "lemonsqueezy",
                    **({"subscription_id": subscription_id} if subscription_id else {}),
                    **({"customer_id": customer_id} if customer_id else {}),
                },
            )
            db.commit()
            db.refresh(org)
            logger.info(f"Updated Organization {org.id} subscription to {new_tier.value}")

    return {"status": "ok", "event": event_name}


def _find_latest_subscription_id(db, org_id: str) -> str | None:
    events = db.scalars(
        select(AuditEvent)
        .where(
            AuditEvent.organization_id == org_id,
            AuditEvent.action == "subscription.updated",
        )
        .order_by(AuditEvent.created_at.desc())
    ).all()
    for event in events:
        meta = event.metadata_json or {}
        if isinstance(meta, dict) and meta.get("subscription_id"):
            return str(meta["subscription_id"])
    return None


def _fetch_lemonsqueezy_subscription(api_key: str, subscription_id: str) -> dict | None:
    req = urllib.request.Request(
        f"https://api.lemonsqueezy.com/v1/subscriptions/{subscription_id}",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Accept": "application/vnd.api+json",
        },
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))


def build_portal_response(db, org: Organization) -> dict:
    """Resolve the Lemon Squeezy customer portal URL or return a sandbox portal summary."""
    tier_val = (
        org.subscription_tier.value
        if hasattr(org.subscription_tier, "value")
        else str(org.subscription_tier)
    )
    subscription_id = _find_latest_subscription_id(db, org.id)
    api_key = settings.lemonsqueezy_api_key

    if api_key and subscription_id:
        try:
            body = _fetch_lemonsqueezy_subscription(api_key, subscription_id)
            urls = (
                (body or {})
                .get("data", {})
                .get("attributes", {})
                .get("urls", {})
            )
            portal_url = urls.get("customer_portal")
            update_pm_url = urls.get("update_payment_method") or portal_url
            if portal_url:
                return {
                    "status": "live",
                    "tier": tier_val,
                    "subscription_id": subscription_id,
                    "portal_url": portal_url,
                    "update_payment_method_url": update_pm_url,
                }
        except Exception as exc:
            logger.warning("Failed to resolve Lemon Squeezy portal for org %s: %s", org.id, exc)

    now = datetime.now(UTC)
    renewal_date = (now + timedelta(days=30)).strftime("%Y-%m-%d")
    amount_usd = 0 if tier_val == "starter" else (9 if tier_val == "pro" else 29)
    return {
        "status": "sandbox",
        "tier": tier_val,
        "portal_url": "/settings/billing?portal=manage",
        "update_payment_method_url": "/settings/billing?portal=manage&tab=payment",
        "renewal_date": renewal_date,
        "invoices": [
            {
                "id": f"INV-{org.id[:6].upper()}-001",
                "date": now.strftime("%Y-%m-%d"),
                "period": now.strftime("%B %Y"),
                "amount_usd": amount_usd,
                "status": "paid" if amount_usd > 0 else "free_tier",
                "description": f"Metis {tier_val.title()} Plan (Sandbox Preview)",
            }
        ],
    }


@router.get("/pricing/portal")
def get_pricing_portal(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return live Lemon Squeezy customer portal URL or sandbox portal summary."""
    org = db.get(Organization, current_user.organization_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")
    return build_portal_response(db, org)


class UpiUtrSubmission(BaseModel):
    tier: str = Field(..., min_length=2, max_length=20)
    utr: str = Field(..., min_length=10, max_length=22)
    tx_ref: str | None = Field(default=None, max_length=64)


@router.get("/pricing/upi/session")
@router.get("/subscriptions/upi/session")
def get_upi_checkout_session(
    tier: str = "pro",
    current_user: User = Depends(get_current_user),
):
    """Generate an authenticated direct single-QR UPI checkout session."""
    return upi_billing.build_upi_session(tier, current_user)


@router.post("/pricing/upi/submit-utr")
@router.post("/subscriptions/upi/submit-utr")
def submit_upi_utr(
    payload: UpiUtrSubmission,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Submit a customer UPI UTR reference for Platform Admin verification."""
    return upi_billing.submit_utr_payment(
        db,
        current_user=current_user,
        tier=payload.tier,
        utr=payload.utr,
        tx_ref=payload.tx_ref,
    )


@router.get("/pricing/upi/requests")
@router.get("/subscriptions/upi/requests")
def list_org_upi_requests(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the authenticated organization's UPI payment verification requests."""
    return {
        "requests": upi_billing.list_upi_requests(
            db, organization_id=current_user.organization_id
        )
    }


# Legacy path support
legacy_router.add_api_route("/pricing/checkout", create_checkout_session, methods=["GET"])
legacy_router.add_api_route("/subscriptions/checkout", create_checkout_session, methods=["GET"])
legacy_router.add_api_route("/pricing/portal", get_pricing_portal, methods=["GET"])
legacy_router.add_api_route("/pricing/upi/session", get_upi_checkout_session, methods=["GET"])
legacy_router.add_api_route("/subscriptions/upi/session", get_upi_checkout_session, methods=["GET"])
legacy_router.add_api_route("/pricing/upi/submit-utr", submit_upi_utr, methods=["POST"])
legacy_router.add_api_route("/subscriptions/upi/submit-utr", submit_upi_utr, methods=["POST"])
legacy_router.add_api_route("/pricing/upi/requests", list_org_upi_requests, methods=["GET"])
legacy_router.add_api_route("/subscriptions/upi/requests", list_org_upi_requests, methods=["GET"])
legacy_router.add_api_route("/webhooks/lemonsqueezy", lemonsqueezy_webhook, methods=["POST"])
