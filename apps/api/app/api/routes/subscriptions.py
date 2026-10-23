from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import Organization, User
from app.services import entitlements

router = APIRouter(prefix="/organizations", tags=["billing"])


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


# Tier changes are only applied by the signature-verified Lemon Squeezy webhook
# in app/api/routes/pricing.py. There is deliberately no self-service endpoint
# that mutates subscription_tier, because it would let any org admin escalate
# to a paid plan without paying.
