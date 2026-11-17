from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select

from app.api.deps import get_current_user
from app.api.routes.pricing import build_portal_response
from app.db.session import get_db
from app.models.entities import TIER_LIMITS, Organization, SubscriptionTier, User
from app.services import entitlements

router = APIRouter(prefix="/organizations", tags=["billing"])
subscriptions_router = APIRouter(prefix="/subscriptions", tags=["billing"])
legacy_subscriptions_router = APIRouter(prefix="/api/subscriptions", tags=["billing"])


@router.get("/{org_id}/billing/usage")
def get_org_usage(
    org_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get real-time usage metrics and entitlement limits for the organization."""
    if current_user.organization_id != org_id:
        raise HTTPException(status_code=403, detail="Not authorized to view this organization.")

    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")

    return entitlements.get_usage_with_limits(db, org)


@router.get("/{org_id}/billing/plans")
def get_plans(
    org_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get all subscription tiers and their features."""
    if current_user.organization_id != org_id:
        raise HTTPException(status_code=403, detail="Not authorized.")
        
    return entitlements.get_plan_comparison()


@subscriptions_router.get("/portal")
@legacy_subscriptions_router.get("/portal")
def get_subscription_portal(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return live Lemon Squeezy customer portal URL or sandbox portal summary."""
    org = db.get(Organization, current_user.organization_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")
    return build_portal_response(db, org)


@subscriptions_router.get("/usage")
@legacy_subscriptions_router.get("/usage")
def get_subscription_usage(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the authenticated organization's real-time entitlement consumption."""
    org = db.get(Organization, current_user.organization_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")

    base_usage = entitlements.get_usage_with_limits(db, org)
    tier_enum = (
        org.subscription_tier
        if isinstance(org.subscription_tier, SubscriptionTier)
        else SubscriptionTier(str(org.subscription_tier))
    )
    limits = TIER_LIMITS.get(tier_enum, TIER_LIMITS[SubscriptionTier.STARTER])

    active_seats = (
        db.scalar(select(func.count(User.id)).where(User.organization_id == org.id)) or 0
    )
    max_users = int(limits.get("max_users", 1))
    mc_used = int(entitlements.get_current_usage(db, org.id, "monte_carlo_runs"))
    mc_limit = int(limits.get("max_monte_carlo_runs_per_month", 10))
    gs_used = int(entitlements.get_current_usage(db, org.id, "guardian_scans"))
    gs_limit = int(limits.get("max_guardian_scans_per_month", 2))

    return {
        **base_usage,
        "tier": tier_enum.value,
        "active_seats": active_seats,
        "max_users": max_users,
        "monte_carlo_runs_used": mc_used,
        "max_monte_carlo_runs_per_month": mc_limit,
        "guardian_scans_used": gs_used,
        "max_guardian_scans_per_month": gs_limit,
        "seats": {"used": active_seats, "limit": max_users},
        "monte_carlo_runs": {"used": mc_used, "limit": mc_limit},
        "guardian_scans": {"used": gs_used, "limit": gs_limit},
    }


# Tier changes are only applied by the signature-verified Lemon Squeezy webhook
# in app/api/routes/pricing.py. There is deliberately no self-service endpoint
# that mutates subscription_tier, because it would let any org admin escalate
# to a paid plan without paying.
