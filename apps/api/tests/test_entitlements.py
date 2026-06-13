import pytest
from app.models.entities import SubscriptionTier, TIER_LIMITS
from app.services.entitlements import check_project_limit, EntitlementError

class MockOrganization:
    def __init__(self, tier):
        self.subscription_tier = tier

def test_starter_tier_limits():
    org = MockOrganization(SubscriptionTier.STARTER)
    limit = TIER_LIMITS[SubscriptionTier.STARTER]["max_projects"]
    
    # Should not raise exception
    check_project_limit(org, limit - 1)
    
    # Should raise exception
    with pytest.raises(EntitlementError):
        check_project_limit(org, limit)

def test_pro_tier_limits():
    org = MockOrganization(SubscriptionTier.PRO)
    limit = TIER_LIMITS[SubscriptionTier.PRO]["max_projects"]
    
    # Should not raise exception
    check_project_limit(org, limit - 1)
    
    # Should raise exception
    with pytest.raises(EntitlementError):
        check_project_limit(org, limit)

def test_team_tier_limits():
    org = MockOrganization(SubscriptionTier.TEAM)
    limit = TIER_LIMITS[SubscriptionTier.TEAM]["max_projects"]
    
    check_project_limit(org, limit - 1)
    
    with pytest.raises(EntitlementError):
        check_project_limit(org, limit)

def test_enterprise_tier_limits():
    org = MockOrganization(SubscriptionTier.ENTERPRISE)
    limit = TIER_LIMITS[SubscriptionTier.ENTERPRISE]["max_projects"]
    
    check_project_limit(org, limit - 1)
    
    with pytest.raises(EntitlementError):
        check_project_limit(org, limit)
