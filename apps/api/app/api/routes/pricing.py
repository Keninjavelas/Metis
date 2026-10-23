import hashlib
import hmac
import json
import logging
import urllib.request

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.entities import Organization, SubscriptionTier, User
from app.services import audit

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
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Paid checkout is not configured on this deployment.",
        )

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
                }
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

    upgrade_events = {"order_created", "subscription_created", "subscription_resumed", "subscription_updated"}
    downgrade_events = {"subscription_expired"}
    if event_name not in upgrade_events | downgrade_events:
        return {"status": "ignored", "event": event_name}

    org_id = custom_data.get("organization_id")
    target_tier_str = custom_data.get("tier")

    if event_name in downgrade_events:
        target_tier_str = SubscriptionTier.STARTER.value
    elif not target_tier_str:
        variant_id = str(data_attr.get("variant_id", ""))
        if settings.lemonsqueezy_team_variant_id and variant_id == str(settings.lemonsqueezy_team_variant_id):
            target_tier_str = "team"
        elif settings.lemonsqueezy_pro_variant_id and variant_id == str(settings.lemonsqueezy_pro_variant_id):
            target_tier_str = "pro"
        else:
            logger.warning("Lemon Squeezy webhook does not map to a known tier: event=%s variant=%s", event_name, variant_id)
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
        old_tier = org.subscription_tier.value if hasattr(org.subscription_tier, "value") else str(org.subscription_tier)
        if old_tier != new_tier.value:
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
                },
            )
            db.commit()
            db.refresh(org)
            logger.info(f"Updated Organization {org.id} subscription to {new_tier.value}")

    return {"status": "ok", "event": event_name}


# Legacy path support
legacy_router.add_api_route("/pricing/checkout", create_checkout_session, methods=["GET"])
legacy_router.add_api_route("/webhooks/lemonsqueezy", lemonsqueezy_webhook, methods=["POST"])
