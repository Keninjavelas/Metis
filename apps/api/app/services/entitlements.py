"""Entitlement engine + usage metering.

Before any state-changing action that consumes a tier-limited resource, the
caller should call `enforce()` to make sure the org is within its tier
limit. After the action, the caller should call `increment_usage()` to keep
the per-organization counter up to date.
"""
from __future__ import annotations

from datetime import UTC, datetime

from fastapi import Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import (
    TIER_LIMITS,
    Organization,
    Project,
    SubscriptionTier,
    UsageRecord,
    User,
)


def _current_period() -> str:
    return datetime.now(UTC).strftime("%Y-%m")


def _limits_for(org: Organization) -> dict:
    return TIER_LIMITS.get(org.subscription_tier, TIER_LIMITS[SubscriptionTier.STARTER])


def get_current_usage(db: Session, organization_id: str, metric: str) -> float:
    period = _current_period()
    record = db.scalar(
        select(UsageRecord).where(
            UsageRecord.organization_id == organization_id,
            UsageRecord.period == period,
            UsageRecord.metric == metric,
        )
    )
    return record.value if record else 0.0


def increment_usage(
    db: Session,
    *,
    organization_id: str,
    metric: str,
    amount: float = 1.0,
) -> None:
    period = _current_period()
    record = db.scalar(
        select(UsageRecord).where(
            UsageRecord.organization_id == organization_id,
            UsageRecord.period == period,
            UsageRecord.metric == metric,
        )
    )
    if record is None:
        record = UsageRecord(
            organization_id=organization_id,
            period=period,
            metric=metric,
            value=amount,
        )
        db.add(record)
    else:
        record.value = (record.value or 0) + amount
        record.updated_at = datetime.now(UTC)
    db.flush()


# ------------------ Enforcement ------------------

class EntitlementError(HTTPException):
    def __init__(self, feature: str, limit: int, current: int, tier):
        tier_name = tier.value if hasattr(tier, "value") else str(tier)
        super().__init__(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail={
                "error": "tier_limit_exceeded",
                "feature": feature,
                "limit": limit,
                "current": current,
                "tier": tier_name,
                "message": (
                    f"Your {tier_name} plan allows {limit} {feature.replace('_', ' ')}; "
                    f"you currently have {current}. Upgrade your plan or remove unused records."
                ),
            },
        )


TierLimitExceeded = EntitlementError


def _count_metric(db: Session, org: Organization, metric: str) -> int:
    from sqlalchemy import func

    if metric in ("users", "members", "max_users"):
        return db.scalar(select(func.count(User.id)).where(User.organization_id == org.id)) or 0
    if metric in ("projects", "max_projects"):
        return (
            db.scalar(
                select(func.count(Project.id)).where(
                    Project.organization_id == org.id,
                    Project.archived_at.is_(None),
                )
            )
            or 0
        )
    if metric in ("workflow_runs", "max_workflow_runs_per_project"):
        from app.models.entities import WorkflowRun

        return (
            db.scalar(
                select(func.count(WorkflowRun.id))
                .join(Project, WorkflowRun.project_id == Project.id)
                .where(Project.organization_id == org.id)
            )
            or 0
        )
    return int(get_current_usage(db, org.id, metric))


def _effective_limit(db: Session, org: Organization, feature: str) -> int:
    limits = _limits_for(org)
    base = int(limits.get(feature, 0))
    override = db.scalar(
        select(UsageRecord).where(
            UsageRecord.organization_id == org.id,
            UsageRecord.period == "override",
            UsageRecord.metric == f"limit:{feature}",
        )
    )
    if override is not None:
        return int(override.value)
    return base


def enforce(
    db: Session,
    *,
    org: Organization,
    feature: str,
    metric: str | None = None,
) -> None:
    """Raise HTTP 402 if `org` cannot perform the given feature.

    `metric` is the usage metric that backs a numeric limit. If `metric` is
    None, the feature is assumed to be a boolean flag (e.g. "byok_allowed").
    """
    limits = _limits_for(org)
    if feature not in limits:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown entitlement feature: {feature}.",
        )

    if metric is not None:
        limit = _effective_limit(db, org, feature)
        current = _count_metric(db, org, metric)
        if limit > 0 and current >= limit:
            raise EntitlementError(feature, limit, current, org.subscription_tier)
        return

    if not bool(limits[feature]):
        tier_name = (
            org.subscription_tier.value
            if hasattr(org.subscription_tier, "value")
            else str(org.subscription_tier)
        )
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail={
                "error": "feature_not_available",
                "feature": feature,
                "tier": tier_name,
                "message": f"The {tier_name} plan does not include {feature.replace('_', ' ')}.",
            },
        )


def check_workflow_run_limit(db: Session, org: Organization, *, project: Project) -> None:
    from sqlalchemy import func

    from app.models.entities import WorkflowRun

    limit = int(_limits_for(org).get("max_workflow_runs_per_project", 0))
    current = (
        db.scalar(
            select(func.count(WorkflowRun.id)).where(WorkflowRun.project_id == project.id)
        )
        or 0
    )
    if limit > 0 and current >= limit:
        raise EntitlementError(
            "workflow_runs_per_project", limit, current, org.subscription_tier
        )


def check_user_limit(db: Session, org: Organization) -> None:
    from sqlalchemy import func

    limit = _effective_limit(db, org, "max_users")
    current = (
        db.scalar(
            select(func.count(User.id)).where(User.organization_id == org.id)
        )
        or 0
    )
    if limit > 0 and current >= limit:
        raise EntitlementError("users", limit, current, org.subscription_tier)


def get_usage_summary(db: Session, organization_id: str) -> dict:
    period = _current_period()
    rows = db.scalars(
        select(UsageRecord).where(
            UsageRecord.organization_id == organization_id,
            UsageRecord.period == period,
        )
    ).all()
    by_metric = {row.metric: row.value for row in rows}
    return {
        "organization_id": organization_id,
        "period": period,
        "projects": int(by_metric.get("projects", 0)),
        "workflow_runs": int(by_metric.get("workflow_runs", 0)),
        "artifacts": int(by_metric.get("artifacts", 0)),
        "storage_bytes": int(by_metric.get("storage_bytes", 0)),
        "api_calls": int(by_metric.get("api_calls", 0)),
    }


def get_usage_with_limits(db: Session, org: Organization) -> dict:
    """Return usage numbers alongside the org's tier limits and warnings."""
    from sqlalchemy import func

    summary = get_usage_summary(db, org.id)
    limits = _limits_for(org)
    tier_name = (
        org.subscription_tier.value
        if hasattr(org.subscription_tier, "value")
        else str(org.subscription_tier)
    )

    # Real-time counts from the DB (not just the usage_records cache)
    current_users = (
        db.scalar(
            select(func.count(User.id)).where(User.organization_id == org.id)
        )
        or 0
    )
    current_projects = (
        db.scalar(
            select(func.count(Project.id)).where(
                Project.organization_id == org.id,
                Project.archived_at.is_(None),
            )
        )
        or 0
    )

    features = []
    for feature_key, limit_val in limits.items():
        if feature_key in ("max_users", "max_projects", "max_workflow_runs_per_project"):
            metric_map = {
                "max_users": ("users", current_users),
                "max_projects": ("projects", current_projects),
                "max_workflow_runs_per_project": (
                    "workflow_runs_per_project",
                    summary.get("workflow_runs", 0),
                ),
            }
            metric_label, current = metric_map[feature_key]
            pct = (current / int(limit_val) * 100) if int(limit_val) > 0 else 0
            warning = pct >= 80
            features.append(
                {
                    "feature": feature_key,
                    "metric": metric_label,
                    "limit": int(limit_val),
                    "current": current,
                    "percentage": round(pct, 1),
                    "warning": warning,
                    "exceeded": current >= int(limit_val),
                }
            )
        elif feature_key == "byok_allowed":
            features.append(
                {
                    "feature": feature_key,
                    "allowed": bool(limit_val),
                    "type": "boolean",
                }
            )
        elif feature_key == "audit_retention_days":
            features.append(
                {
                    "feature": feature_key,
                    "limit": int(limit_val),
                    "type": "retention",
                }
            )

    return {
        "organization_id": org.id,
        "tier": tier_name,
        "period": summary["period"],
        "usage": summary,
        "features": features,
    }


def get_historical_usage(db: Session, organization_id: str, months: int = 6) -> list[dict]:
    """Return usage records for the last N months."""
    from datetime import timedelta

    now = datetime.now(UTC)
    periods = []
    for i in range(months):
        d = now.replace(day=1) - timedelta(days=30 * i)
        periods.append(d.strftime("%Y-%m"))
    periods.reverse()

    rows = db.scalars(
        select(UsageRecord).where(
            UsageRecord.organization_id == organization_id,
            UsageRecord.period.in_(periods),
        )
    ).all()

    by_period: dict[str, dict[str, float]] = {p: {} for p in periods}
    for row in rows:
        by_period.setdefault(row.period, {})[row.metric] = row.value

    return [
        {
            "period": p,
            "projects": int(by_period.get(p, {}).get("projects", 0)),
            "workflow_runs": int(by_period.get(p, {}).get("workflow_runs", 0)),
            "artifacts": int(by_period.get(p, {}).get("artifacts", 0)),
            "storage_bytes": int(by_period.get(p, {}).get("storage_bytes", 0)),
            "api_calls": int(by_period.get(p, {}).get("api_calls", 0)),
            "llm_tokens": int(by_period.get(p, {}).get("llm_tokens", 0)),
            "llm_cost_usd": float(by_period.get(p, {}).get("llm_cost_usd", 0)),
        }
        for p in periods
    ]


def check_feature(db: Session, org: Organization, feature: str) -> dict:
    """Return availability and usage for a feature on the org's tier."""
    limits = _limits_for(org)
    tier_name = (
        org.subscription_tier.value
        if hasattr(org.subscription_tier, "value")
        else str(org.subscription_tier)
    )
    if feature not in limits:
        return {
            "feature": feature,
            "allowed": False,
            "tier": tier_name,
            "message": f"Unknown feature: {feature}.",
        }

    value = limits[feature]
    if feature in ("max_users", "max_projects", "max_workflow_runs_per_project"):
        metric = {
            "max_users": "users",
            "max_projects": "projects",
            "max_workflow_runs_per_project": "workflow_runs",
        }[feature]
        current = _count_metric(db, org, metric)
        return {
            "feature": feature,
            "allowed": current < int(value),
            "tier": tier_name,
            "limit": int(value),
            "current": current,
        }
    if feature == "audit_retention_days":
        return {"feature": feature, "allowed": True, "tier": tier_name, "limit": int(value)}
    return {"feature": feature, "allowed": bool(value), "tier": tier_name}


def get_plan_comparison() -> list[dict]:
    """Return a structured comparison of all subscription tiers."""
    plans = []
    for tier, limits in TIER_LIMITS.items():
        plans.append(
            {
                "tier": tier.value,
                "max_users": int(limits.get("max_users", 0)),
                "max_projects": int(limits.get("max_projects", 0)),
                "max_workflow_runs_per_project": int(
                    limits.get("max_workflow_runs_per_project", 0)
                ),
                "byok_allowed": bool(limits.get("byok_allowed", False)),
                "audit_retention_days": int(limits.get("audit_retention_days", 0)),
                "governance": bool(limits.get("governance", False)),
                "sso": bool(limits.get("sso", False)),
                "knowledge_search": bool(limits.get("knowledge_search", False)),
            }
        )
    return plans


def check_project_limit(db_or_org, org_or_count=None) -> None:
    """Check if org project count has reached its subscription limit."""
    if hasattr(db_or_org, "subscription_tier"):
        org = db_or_org
        current_project_count = org_or_count if isinstance(org_or_count, int) else 0
    else:
        db = db_or_org
        org = org_or_count
        if not org:
            return
        current_project_count = _count_metric(db, org, "projects")

    limits = _limits_for(org)
    max_projects = int(limits.get("max_projects", 0))
    if max_projects > 0 and current_project_count >= max_projects:
        raise EntitlementError(
            "projects", max_projects, current_project_count, org.subscription_tier
        )


def check_monte_carlo_limit(db: Session, org: Organization) -> None:
    limit = int(_limits_for(org).get("max_monte_carlo_runs_per_month", 10))
    current = int(get_current_usage(db, org.id, "monte_carlo_runs"))
    if limit > 0 and current >= limit:
        raise EntitlementError("monte_carlo_runs", limit, current, org.subscription_tier)


def check_guardian_scan_limit(db: Session, org: Organization) -> None:
    limit = int(_limits_for(org).get("max_guardian_scans_per_month", 2))
    current = int(get_current_usage(db, org.id, "guardian_scans"))
    if limit > 0 and current >= limit:
        raise EntitlementError("guardian_scans", limit, current, org.subscription_tier)


def require_monte_carlo_quota(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Organization:
    org = db.get(Organization, current_user.organization_id)
    if org is not None:
        check_monte_carlo_limit(db, org)
    return org


def require_guardian_scan_quota(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Organization:
    org = db.get(Organization, current_user.organization_id)
    if org is not None:
        check_guardian_scan_limit(db, org)
    return org


def require_seat_quota(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Organization:
    org = db.get(Organization, current_user.organization_id)
    if org is not None:
        check_user_limit(db, org)
    return org


