"""Entitlement engine + usage metering.

Before any state-changing action that consumes a tier-limited resource, the
caller should call `enforce()` to make sure the org is within its tier
limit. After the action, the caller should call `increment_usage()` to keep
the per-organization counter up to date.
"""
from __future__ import annotations

from datetime import UTC, datetime
from typing import Iterable

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import (
    Organization,
    Project,
    SubscriptionTier,
    TIER_LIMITS,
    UsageRecord,
    User,
    WorkflowRun,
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

class TierLimitExceeded(HTTPException):
    def __init__(self, feature: str, limit: int, current: int, tier: str):
        super().__init__(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail={
                "error": "tier_limit_exceeded",
                "feature": feature,
                "limit": limit,
                "current": current,
                "tier": tier.value if hasattr(tier, "value") else str(tier),
                "message": (
                    f"Your {tier} plan allows {limit} {feature}; you currently have {current}. "
                    "Upgrade your plan or remove unused records."
                ),
            },
        )


def enforce(
    db: Session,
    *,
    org: Organization,
    feature: str,
    metric: str | None = None,
) -> None:
    """Raise HTTP 402 if `org` cannot perform the given feature.

    `metric` is the usage metric that backs the limit (e.g. "projects",
    "workflow_runs"). If `metric` is None, the feature is assumed to be a
    boolean flag (e.g. "byok").
    """
    limits = _limits_for(org)
    tier_name = org.subscription_tier.value if hasattr(org.subscription_tier, "value") else str(org.subscription_tier)

    # Boolean features
    if metric is None:
        allowed = bool(limits.get(feature, True))
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail={
                    "error": "feature_unavailable",
                    "feature": feature,
                    "tier": tier_name,
                    "message": f"The '{feature}' feature is not available on the {tier_name} plan.",
                },
            )
        return

    # Counted features
    if feature not in limits:
        return
    limit = int(limits[feature])
    current = int(get_current_usage(db, org.id, metric))
    if current >= limit:
        raise TierLimitExceeded(feature=feature, limit=limit, current=current, tier=org.subscription_tier)


def check_project_limit(db: Session, org: Organization) -> None:
    enforce(db, org=org, feature="max_projects", metric="projects")


def check_workflow_run_limit(db: Session, org: Organization, *, project: Project) -> None:
    # Per-project run cap (most important cost-control)
    from sqlalchemy import func
    current = db.scalar(
        select(func.count(WorkflowRun.id)).where(WorkflowRun.project_id == project.id)
    ) or 0
    limits = _limits_for(org)
    limit = int(limits.get("max_workflow_runs_per_project", 1_000))
    if current >= limit:
        raise TierLimitExceeded(
            feature="max_workflow_runs_per_project",
            limit=limit,
            current=current,
            tier=org.subscription_tier,
        )


def check_user_limit(db: Session, org: Organization) -> None:
    from sqlalchemy import func
    current = db.scalar(
        select(func.count(User.id)).where(User.organization_id == org.id)
    ) or 0
    limits = _limits_for(org)
    limit = int(limits.get("max_users", 1_000))
    if current >= limit:
        raise TierLimitExceeded(
            feature="max_users",
            limit=limit,
            current=current,
            tier=org.subscription_tier,
        )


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
    """Check whether a specific feature is available for the org's tier."""
    limits = _limits_for(org)
    tier_name = (
        org.subscription_tier.value
        if hasattr(org.subscription_tier, "value")
        else str(org.subscription_tier)
    )
    if feature in limits:
        val = limits[feature]
        if isinstance(val, bool):
            return {"feature": feature, "allowed": val, "tier": tier_name}
        return {
            "feature": feature,
            "allowed": True,
            "limit": int(val),
            "tier": tier_name,
        }
    return {"feature": feature, "allowed": True, "tier": tier_name}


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
                "governance": tier.value == "enterprise",
                "sso": tier.value == "enterprise",
                "knowledge_search": tier.value in ("team", "enterprise"),
            }
        )
    return plans
