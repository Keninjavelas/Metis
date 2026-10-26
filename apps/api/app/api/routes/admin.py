"""Platform-owner views: who created an account and what they are paying for.

Every endpoint here is gated on `require_platform_admin` (the
PLATFORM_ADMIN_EMAILS allowlist), never on an organization role: self-serve
signup makes its creator an ADMIN of their own organization, so that role
carries no platform-wide meaning.
"""
from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select

from app.api.deps import require_platform_admin
from app.db.session import get_db
from app.models.entities import Organization, Project, SubscriptionTier, User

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
    }
