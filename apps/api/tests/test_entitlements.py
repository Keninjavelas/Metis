import pytest
from fastapi import HTTPException

from app.models.entities import (
    Project,
    SubscriptionTier,
    TIER_LIMITS,
    User,
    UserRole,
    WorkflowRun,
)
from app.services.entitlements import (
    EntitlementError,
    check_feature,
    check_project_limit,
    check_user_limit,
    check_workflow_run_limit,
    enforce,
    get_plan_comparison,
)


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

def _make_user(db, org, email):
    user = User(
        email=email,
        full_name="Entitlement Test",
        role=UserRole.ADMIN,
        organization_id=org.id,
        is_active=True,
    )
    db.add(user)
    db.commit()
    return user


def _make_project(db, org, name):
    project = Project(
        name=name,
        description="",
        source_text="Requirements",
        organization_id=org.id,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


def test_enforce_boolean_feature_tiers(db, org):
    enforce(db, org=org, feature="byok_allowed")
    with pytest.raises(HTTPException) as starter:
        enforce(db, org=org, feature="knowledge_search")
    assert starter.value.status_code == 402
    assert starter.value.detail["error"] == "feature_not_available"

    org.subscription_tier = SubscriptionTier.PRO
    db.commit()
    enforce(db, org=org, feature="knowledge_search")
    with pytest.raises(HTTPException):
        enforce(db, org=org, feature="governance")

    org.subscription_tier = SubscriptionTier.TEAM
    db.commit()
    enforce(db, org=org, feature="governance")


def test_enforce_rejects_unknown_feature(db, org):
    with pytest.raises(HTTPException) as exc:
        enforce(db, org=org, feature="not_a_plan_feature")
    assert exc.value.status_code == 400


def test_user_limit_blocks_extra_seat(db, org):
    _make_user(db, org, "first@entitlements.test")
    with pytest.raises(EntitlementError) as exc:
        check_user_limit(db, org)
    assert exc.value.status_code == 402
    assert exc.value.detail["feature"] == "users"

    org.subscription_tier = SubscriptionTier.PRO
    db.commit()
    check_user_limit(db, org)


def test_workflow_run_limit_is_per_project(db, org):
    project = _make_project(db, org, "Starter Project")
    other = _make_project(db, org, "Other Project")
    for index in range(4):
        db.add(WorkflowRun(project_id=project.id, status="completed", version=index + 1))
    db.add(WorkflowRun(project_id=other.id, status="completed", version=1))
    db.commit()
    check_workflow_run_limit(db, org, project=project)

    db.add(WorkflowRun(project_id=project.id, status="completed", version=5))
    db.commit()
    with pytest.raises(EntitlementError) as exc:
        check_workflow_run_limit(db, org, project=project)
    assert exc.value.detail["limit"] == 5
    assert exc.value.detail["current"] == 5

    org.subscription_tier = SubscriptionTier.PRO
    db.commit()
    check_workflow_run_limit(db, org, project=project)


def test_check_project_limit_uses_live_count(db, org):
    for index in range(TIER_LIMITS[SubscriptionTier.STARTER]["max_projects"] - 1):
        _make_project(db, org, f"Project {index}")
    check_project_limit(db, org)
    _make_project(db, org, "Final Project")
    with pytest.raises(EntitlementError) as exc:
        check_project_limit(db, org)
    assert exc.value.detail["feature"] == "projects"


def test_check_feature_reports_limits(db, org):
    starter = check_feature(db, org, "knowledge_search")
    assert starter["allowed"] is False
    assert starter["tier"] == "starter"

    project_limit = check_feature(db, org, "max_projects")
    assert project_limit["limit"] == TIER_LIMITS[SubscriptionTier.STARTER]["max_projects"]
    assert project_limit["current"] == 0
    assert project_limit["allowed"] is True

    org.subscription_tier = SubscriptionTier.PRO
    db.commit()
    assert check_feature(db, org, "knowledge_search")["allowed"] is True


def test_plan_comparison_matches_tier_limits():
    plans = {plan["tier"]: plan for plan in get_plan_comparison()}
    assert plans["starter"]["knowledge_search"] is False
    assert plans["pro"]["knowledge_search"] is True
    assert plans["team"]["governance"] is True
    assert plans["team"]["sso"] is False
    assert plans["enterprise"]["sso"] is True
