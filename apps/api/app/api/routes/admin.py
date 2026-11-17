"""Platform-owner views: who created an account and what they are paying for.

Every endpoint here is gated on `require_platform_admin` (the
PLATFORM_ADMIN_EMAILS allowlist), never on an organization role: self-serve
signup makes its creator an ADMIN of their own organization, so that role
carries no platform-wide meaning.
"""
from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, or_, select

from app.api.deps import require_platform_admin
from app.db.session import get_db
from app.models.entities import (
    TIER_LIMITS,
    ArchitecturePattern,
    ArchitectureReview,
    AuditEvent,
    BenchmarkRun,
    GuardianSettings,
    KnowledgeChunk,
    Organization,
    Plugin,
    Project,
    ProviderConfiguration,
    SubscriptionTier,
    TelemetryEvent,
    UsageRecord,
    User,
)
from app.services import audit, upi_billing
from app.services.circuit_breaker import circuit_breaker_instance

router = APIRouter(prefix="/admin", tags=["admin"])

_TIER_VALUES = [tier.value for tier in SubscriptionTier]


@router.get("/accounts")
def list_accounts(
    db=Depends(get_db),
    current_user: User = Depends(require_platform_admin),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    tier: str | None = Query(None, description="Filter by subscription tier."),
    q: str | None = Query(None, description="Match organization name or a member email/name."),
    include_seeded: bool = Query(True, description="Include organizations created by the demo seed."),
):
    """One row per organization: who created it, its tier, and how much they use."""
    normalized_tier = tier.strip().lower() if tier else None
    if normalized_tier and normalized_tier not in _TIER_VALUES:
        normalized_tier = None

    stmt = select(Organization)
    if not include_seeded:
        stmt = stmt.where(Organization.is_seeded.is_(False))
    if normalized_tier:
        stmt = stmt.where(Organization.subscription_tier == SubscriptionTier(normalized_tier))
    if q and q.strip():
        needle = f"%{q.strip().lower()}%"
        matching_org_ids = (
            select(User.organization_id)
            .where(
                or_(
                    func.lower(User.email).like(needle),
                    func.lower(User.full_name).like(needle),
                )
            )
            .union(
                select(Organization.id).where(func.lower(Organization.name).like(needle))
            )
            .subquery()
        )
        stmt = stmt.where(Organization.id.in_(select(matching_org_ids.c[0])))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    orgs = list(
        db.scalars(
            stmt.order_by(Organization.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
        )
    )
    org_ids = [org.id for org in orgs]

    members: dict[str, int] = dict(
        db.execute(
            select(User.organization_id, func.count()).where(User.organization_id.in_(org_ids)).group_by(
                User.organization_id
            )
        ).all()
    )
    projects: dict[str, int] = dict(
        db.execute(
            select(Project.organization_id, func.count()).where(Project.organization_id.in_(org_ids)).group_by(
                Project.organization_id
            )
        ).all()
    )
    demo_projects: dict[str, int] = dict(
        db.execute(
            select(Project.organization_id, func.count())
            .where(Project.organization_id.in_(org_ids), Project.is_demo.is_(True))
            .group_by(Project.organization_id)
        ).all()
    )
    # Oldest user per organization is the account creator: signup writes the
    # founder first, everyone else arrives through a team invite.
    creators: dict[str, User] = {}
    for user in db.scalars(
        select(User).where(User.organization_id.in_(org_ids)).order_by(User.created_at.asc())
    ):
        creators.setdefault(user.organization_id, user)

    accounts = []
    for org in orgs:
        creator = creators.get(org.id)
        tier_value = (
            org.subscription_tier.value
            if hasattr(org.subscription_tier, "value")
            else str(org.subscription_tier)
        )
        accounts.append(
            {
                "organization_id": org.id,
                "organization_name": org.name,
                "subscription_tier": tier_value,
                "is_seeded": bool(org.is_seeded),
                "created_at": org.created_at,
                "members": members.get(org.id, 0),
                "projects": projects.get(org.id, 0),
                "demo_projects": demo_projects.get(org.id, 0),
                "creator": None
                if creator is None
                else {
                    "id": creator.id,
                    "email": creator.email,
                    "full_name": creator.full_name,
                    "role": creator.role.value if hasattr(creator.role, "value") else str(creator.role),
                    "is_active": creator.is_active,
                    "email_verified": creator.email_verified,
                    "created_at": creator.created_at,
                    "last_login_at": creator.last_login_at,
                },
            }
        )

    return {"accounts": accounts, "total": total, "page": page, "page_size": page_size, "summary": _summary(db)}


@router.get("/accounts/summary")
def account_summary(
    db=Depends(get_db),
    current_user: User = Depends(require_platform_admin),
):
    """Tier mix and signup velocity, without the account rows."""
    return _summary(db)


def _summary(db) -> dict:
    now = datetime.now(UTC)
    tiers = {value: 0 for value in _TIER_VALUES}
    for raw, count in db.execute(
        select(Organization.subscription_tier, func.count()).group_by(Organization.subscription_tier)
    ).all():
        value = raw.value if hasattr(raw, "value") else str(raw)
        tiers[value] = tiers.get(value, 0) + count

    # Inventory counts (organizations, users, tier mix) stay platform-wide.
    # Traction counts (paying tiers, signup velocity) never credit the demo seed.
    def signups_since(days: int) -> int:
        cutoff = now - timedelta(days=days)
        counted = 0
        statement = (
            select(User.created_at)
            .join(Organization, Organization.id == User.organization_id)
            .where(Organization.is_seeded.is_(False))
        )
        for created_at in db.execute(statement).scalars():
            moment = created_at if created_at.tzinfo else created_at.replace(tzinfo=UTC)
            if moment >= cutoff:
                counted += 1
        return counted

    return {
        "organizations": db.scalar(select(func.count()).select_from(Organization)) or 0,
        "seeded_organizations": db.scalar(
            select(func.count()).select_from(Organization).where(Organization.is_seeded.is_(True))
        )
        or 0,
        "users": db.scalar(select(func.count()).select_from(User)) or 0,
        "tiers": tiers,
        "unverified_users": db.scalar(select(func.count()).select_from(User).where(User.email_verified.is_(False)))
        or 0,
        "inactive_users": db.scalar(select(func.count()).select_from(User).where(User.is_active.is_(False))) or 0,
        "signups_last_7_days": signups_since(7),
        "signups_last_30_days": signups_since(30),
        # A seeded demo tenant is never a paying customer, so it is excluded here.
        "pro_or_above": db.scalar(
            select(func.count())
            .select_from(Organization)
            .where(
                Organization.is_seeded.is_(False),
                Organization.subscription_tier.in_(
                    [SubscriptionTier.PRO, SubscriptionTier.TEAM, SubscriptionTier.ENTERPRISE]
                ),
            )
        )
        or 0,
        "circuit_breakers": circuit_breaker_instance.snapshot_status(),
    }


class AdminOrganizationPatch(BaseModel):
    tier: str | None = None
    max_users: int | None = Field(default=None, ge=1, le=100_000)
    is_active: bool | None = None


@router.patch("/organizations/{org_id}")
def update_organization(
    org_id: str,
    payload: AdminOrganizationPatch,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(require_platform_admin),
):
    """Update an organization's subscription tier, user limit override, or member activation state."""
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found.")

    changes: dict[str, object] = {}
    if payload.tier is not None:
        normalized_tier = payload.tier.strip().lower()
        if normalized_tier not in _TIER_VALUES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid tier '{payload.tier}'. Must be one of {_TIER_VALUES}.",
            )
        org.subscription_tier = SubscriptionTier(normalized_tier)
        changes["tier"] = normalized_tier

    if payload.max_users is not None:
        override = db.scalar(
            select(UsageRecord).where(
                UsageRecord.organization_id == org.id,
                UsageRecord.period == "override",
                UsageRecord.metric == "limit:max_users",
            )
        )
        if override is None:
            override = UsageRecord(
                organization_id=org.id,
                period="override",
                metric="limit:max_users",
                value=float(payload.max_users),
            )
            db.add(override)
        else:
            override.value = float(payload.max_users)
        changes["max_users"] = payload.max_users

    if payload.is_active is not None:
        org_users = db.scalars(select(User).where(User.organization_id == org.id)).all()
        for member in org_users:
            member.is_active = bool(payload.is_active)
        changes["is_active"] = bool(payload.is_active)

    audit.record(
        db,
        organization_id=org.id,
        actor=current_user,
        action="admin.organization.updated",
        resource_type="organization",
        resource_id=org.id,
        request=request,
        metadata=changes,
    )
    db.commit()
    db.refresh(org)

    effective_max_users = payload.max_users
    if effective_max_users is None:
        existing_override = db.scalar(
            select(UsageRecord).where(
                UsageRecord.organization_id == org.id,
                UsageRecord.period == "override",
                UsageRecord.metric == "limit:max_users",
            )
        )
        effective_max_users = (
            int(existing_override.value)
            if existing_override is not None
            else int(TIER_LIMITS.get(org.subscription_tier, TIER_LIMITS[SubscriptionTier.STARTER])["max_users"])
        )

    active_users = (
        db.scalar(
            select(func.count(User.id)).where(User.organization_id == org.id, User.is_active.is_(True))
        )
        or 0
    )
    return {
        "organization_id": org.id,
        "organization_name": org.name,
        "subscription_tier": org.subscription_tier.value
        if hasattr(org.subscription_tier, "value")
        else str(org.subscription_tier),
        "max_users": effective_max_users,
        "active_users": active_users,
        "is_active": bool(active_users > 0) if payload.is_active is None else bool(payload.is_active),
    }


@router.delete("/organizations/{org_id}")
def delete_organization(
    org_id: str,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(require_platform_admin),
):
    """Permanently delete a non-seeded organization and record an audit event."""
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found.")
    if org.id == current_user.organization_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete the active platform administrator organization.",
        )
    if org.is_seeded:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete a seeded demo organization.",
        )

    org_name = org.name
    for model in (
        UsageRecord,
        ProviderConfiguration,
        ArchitecturePattern,
        GuardianSettings,
        ArchitectureReview,
        BenchmarkRun,
        KnowledgeChunk,
        Plugin,
        TelemetryEvent,
        AuditEvent,
    ):
        if hasattr(model, "organization_id"):
            db.execute(delete(model).where(model.organization_id == org.id))

    db.delete(org)
    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="admin.organization.deleted",
        resource_type="organization",
        resource_id=org_id,
        request=request,
        metadata={"deleted_organization_id": org_id, "deleted_organization_name": org_name},
    )
    db.commit()
    return {"deleted": True, "organization_id": org_id}


class AdminUpiDecision(BaseModel):
    decision: str = Field(..., pattern="^(approve|reject)$")
    notes: str | None = Field(default=None, max_length=300)


@router.get("/upi-requests")
def admin_list_upi_requests(
    status_filter: str | None = Query(None, alias="status"),
    db=Depends(get_db),
    current_user: User = Depends(require_platform_admin),
):
    """List submitted UPI payment verification requests across organizations."""
    return {
        "requests": upi_billing.list_upi_requests(db, status_filter=status_filter),
        "upi_configured": upi_billing.is_upi_configured(),
    }


@router.post("/upi-requests/{request_id}/decision")
def admin_decide_upi_request(
    request_id: str,
    payload: AdminUpiDecision,
    db=Depends(get_db),
    current_user: User = Depends(require_platform_admin),
):
    """Approve or reject a submitted UPI UTR payment request (Platform Admin only)."""
    return upi_billing.decide_upi_request(
        db,
        admin_user=current_user,
        request_id=request_id,
        decision=payload.decision,
        notes=payload.notes,
    )
