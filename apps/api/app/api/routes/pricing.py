import hmac
import hashlib
import json
import logging
import urllib.request
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, Header, status
from sqlalchemy import select

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.entities import Organization, User, UserRole, SubscriptionTier
from app.services import audit, entitlements

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["pricing", "payments"])
legacy_router = APIRouter(prefix="", tags=["pricing", "payments"])


@router.get("/pricing/checkout")
@router.get("/subscriptions/checkout")

def create_checkout_session(
    tier: str = "pro",
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate a Lemon Squeezy checkout URL for the requested subscription tier."""
    normalized_tier = tier.lower().strip()
    if normalized_tier not in ("pro", "team", "enterprise"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid subscription tier selected. Must be 'pro' or 'team'.",
        )

    # Determine Product/Variant ID from config
    if normalized_tier == "pro":
        store_variant_id = settings.lemonsqueezy_pro_variant_id or settings.lemonsqueezy_pro_product_id or "variant_pro_19"
    elif normalized_tier == "team":
        store_variant_id = settings.lemonsqueezy_team_variant_id or settings.lemonsqueezy_team_product_id or "variant_team_49"
    else:
        store_variant_id = settings.lemonsqueezy_pro_variant_id or "variant_enterprise_99"

    api_key = settings.lemonsqueezy_api_key
    store_id = settings.lemonsqueezy_store_id

    # If Lemon Squeezy API Key and Store ID are provided, call API
    if api_key and store_id:
        try:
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
                                "id": str(store_variant_id),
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
            with urllib.request.urlopen(req, timeout=10) as resp:
                result = json.loads(resp.read().decode("utf-8"))
                checkout_url = result["data"]["attributes"]["url"]
                return {"checkout_url": checkout_url, "embed": True}
        except Exception as e:
            logger.warning(f"Lemon Squeezy API call failed: {e}. Falling back to hosted checkout URL generator.")

    # Fallback / Direct overlay URL generator when testing or using direct variant link
    fallback_url = f"https://metis.lemonsqueezy.com/checkout/buy/{store_variant_id}?checkout[custom][organization_id]={current_user.organization_id}&checkout[custom][tier]={normalized_tier}&checkout[email]={current_user.email}&embed=1"
    return {
        "checkout_url": fallback_url,
        "tier": normalized_tier,
        "embed": True,
        "mode": "demo" if not api_key else "live"
    }


@router.post("/webhooks/lemonsqueezy")
async def lemonsqueezy_webhook(
    request: Request,
    x_signature: Optional[str] = Header(None, alias="X-Signature"),
    db=Depends(get_db),
):
    """Handle Lemon Squeezy payment webhooks (order_created, subscription_created)."""
    raw_body = await request.body()
    webhook_secret = settings.lemonsqueezy_webhook_secret

    # Verify HMAC signature if secret configured
    if webhook_secret and x_signature:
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

    org_id = custom_data.get("organization_id")
    target_tier_str = custom_data.get("tier")

    # Determine tier if not explicitly in custom_data
    if not target_tier_str:
        variant_id = str(data_attr.get("variant_id", ""))
        product_id = str(data_attr.get("product_id", ""))
        if (settings.lemonsqueezy_team_variant_id and variant_id == str(settings.lemonsqueezy_team_variant_id)) or \
           (settings.lemonsqueezy_team_product_id and product_id == str(settings.lemonsqueezy_team_product_id)):
            target_tier_str = "team"
        else:
            target_tier_str = "pro"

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
        try:
            new_tier = SubscriptionTier(target_tier_str)
        except ValueError:
            new_tier = SubscriptionTier.PRO

        old_tier = org.subscription_tier.value if hasattr(org.subscription_tier, "value") else str(org.subscription_tier)
        org.subscription_tier = new_tier
        
        audit.record(
            db,
            organization_id=org.id,
            actor=None,
            action="subscription.upgraded",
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
        logger.info(f"Successfully upgraded Organization {org.id} to {new_tier.value}")

    return {"status": "ok", "event": event_name}


# Legacy path support
legacy_router.add_api_route("/api/pricing/checkout", create_checkout_session, methods=["GET"])
legacy_router.add_api_route("/api/webhooks/lemonsqueezy", lemonsqueezy_webhook, methods=["POST"])
