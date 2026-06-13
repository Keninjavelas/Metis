from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import Organization, User, UserRole, SubscriptionTier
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


class UpgradeRequest(BaseModel):
    tier: str


@router.post("/{org_id}/billing/upgrade")
def upgrade_subscription(
    org_id: str,
    payload: UpgradeRequest,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Simulate a mock checkout to upgrade or downgrade a subscription tier."""
    if current_user.organization_id != org_id:
        raise HTTPException(status_code=403, detail="Not authorized.")
        
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can manage billing.")

    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")

    try:
        new_tier = SubscriptionTier(payload.tier)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid subscription tier.")

    # Prevent downgrade if limits are already exceeded for the target tier
    # We do a dry run of the target tier by temporarily setting it on a mocked org
    # to see if it violates user/project limits.
    mock_org = Organization(id=org.id, subscription_tier=new_tier)
    
    try:
        entitlements.check_user_limit(db, mock_org)
        entitlements.check_project_limit(db, mock_org)
        # Cannot easily check workflow run per project limit globally here without a complex query
    except entitlements.TierLimitExceeded as e:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot downgrade to {new_tier.value}. {e.detail.get('message')}"
        )

    org.subscription_tier = new_tier
    db.commit()
    
    return {"status": "success", "tier": org.subscription_tier.value}
