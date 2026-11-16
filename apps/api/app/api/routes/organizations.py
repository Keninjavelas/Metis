from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import Organization, SubscriptionTier, User, UserRole
from app.schemas.api import OrganizationRead, UserRead
from app.services import audit, entitlements
from app.services.auth import hash_password

router = APIRouter(prefix="/organizations", tags=["organizations"])


class OrganizationCreate(BaseModel):
    name: str


class UserCreate(BaseModel):
    email: str
    full_name: str
    role: UserRole = UserRole.VIEWER
    password: str | None = None


@router.get("/me", response_model=OrganizationRead)
def get_my_organization(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    org = db.scalar(
        select(Organization)
        .options(selectinload(Organization.users))
        .where(Organization.id == current_user.organization_id)
    )
    if not org:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found.",
        )
    return OrganizationRead.model_validate(org)


@router.get("/me/usage")
def get_my_usage(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return entitlements.get_usage_summary(db, current_user.organization_id)


@router.get("/me/usage/detailed")
def get_my_usage_detailed(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return usage with limits, warnings, and progress percentages."""
    org = db.get(Organization, current_user.organization_id)
    if not org:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found.",
        )
    return entitlements.get_usage_with_limits(db, org)


@router.get("/me/usage/history")
def get_my_usage_history(
    months: int = 6,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return usage data for the last N months."""
    return entitlements.get_historical_usage(
        db, current_user.organization_id, months=min(months, 12)
    )


@router.get("/me/entitlements/{feature}")
def check_my_entitlement(
    feature: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Check whether a specific feature is available for the org's tier."""
    org = db.get(Organization, current_user.organization_id)
    if not org:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found.",
        )
    return entitlements.check_feature(db, org, feature)


@router.get("/plans")
def list_plans():
    """Public endpoint: return plan comparison for pricing/upgrade pages."""
    return entitlements.get_plan_comparison()


@router.get("/me/audit")
def list_my_audit_events(
    limit: int = 100,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from app.models.entities import AuditEvent
    from app.schemas.api import AuditEventRead
    rows = db.scalars(
        select(AuditEvent)
        .where(AuditEvent.organization_id == current_user.organization_id)
        .order_by(AuditEvent.created_at.desc())
        .limit(min(limit, 1000))
    ).all()
    return [AuditEventRead.model_validate(row) for row in rows]


@router.get("/me/export")
def export_my_organization_data(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """GDPR Article 20 / SOC2 data portability export for organization admins."""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only organization admins can export workspace data.",
        )

    from datetime import UTC, datetime

    from app.models.entities import AuditEvent, Project, WorkflowRun
    from app.schemas.api import AuditEventRead, WorkflowRunRead

    org = db.scalar(
        select(Organization)
        .options(selectinload(Organization.users))
        .where(Organization.id == current_user.organization_id)
    )
    if not org:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found.",
        )

    projects = db.scalars(
        select(Project).where(Project.organization_id == org.id)
    ).all()
    project_ids = [p.id for p in projects]
    runs = (
        db.scalars(
            select(WorkflowRun)
            .options(selectinload(WorkflowRun.agent_outputs), selectinload(WorkflowRun.artifacts))
            .where(WorkflowRun.project_id.in_(project_ids))
            .order_by(WorkflowRun.started_at.desc())
        ).all()
        if project_ids
        else []
    )
    audits = db.scalars(
        select(AuditEvent)
        .where(AuditEvent.organization_id == org.id)
        .order_by(AuditEvent.created_at.desc())
        .limit(1000)
    ).all()

    audit.record(
        db,
        organization_id=org.id,
        actor=current_user,
        action="organization.exported",
        resource_type="organization",
        resource_id=org.id,
    )
    db.commit()

    return {
        "exported_at": datetime.now(UTC).isoformat(),
        "organization": OrganizationRead.model_validate(org).model_dump(mode="json"),
        "projects": [
            {
                "id": p.id,
                "name": p.name,
                "description": p.description,
                "frameworks": p.frameworks,
                "is_demo": p.is_demo,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p in projects
        ],
        "workflow_runs": [WorkflowRunRead.model_validate(r).model_dump(mode="json") for r in runs],
        "audit_events": [AuditEventRead.model_validate(a).model_dump(mode="json") for a in audits],
    }


@router.get("", response_model=list[OrganizationRead])
def list_organizations(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List organizations. Admins see all, others see only their own."""
    if current_user.role == UserRole.ADMIN:
        orgs = db.scalars(
            select(Organization).options(selectinload(Organization.users))
        ).all()
    else:
        orgs = db.scalars(
            select(Organization)
            .options(selectinload(Organization.users))
            .where(Organization.id == current_user.organization_id)
        ).all()
    return [OrganizationRead.model_validate(org) for org in orgs]


@router.post("", response_model=OrganizationRead, status_code=status.HTTP_201_CREATED)
def create_organization(
    org_in: OrganizationCreate,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can create organizations.",
        )
    org = Organization(
        name=org_in.name,
        subscription_tier=SubscriptionTier.STARTER,
    )
    db.add(org)
    db.commit()
    db.refresh(org)
    return OrganizationRead.model_validate(org)


@router.get("/{org_id}", response_model=OrganizationRead)
def get_organization(
    org_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != UserRole.ADMIN and org_id != current_user.organization_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found.",
        )
    org = db.scalar(
        select(Organization)
        .options(selectinload(Organization.users))
        .where(Organization.id == org_id)
    )
    if not org:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found.",
        )
    return OrganizationRead.model_validate(org)


@router.post("/{org_id}/users", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def add_user_to_org(
    org_id: str,
    user_in: UserCreate,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Only admins of the target org can add users
    if current_user.role != UserRole.ADMIN or current_user.organization_id != org_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can add users to this organization.",
        )
    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found.",
        )
    entitlements.check_user_limit(db, org)

    existing = db.scalar(select(User).where(User.email == user_in.email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered.",
        )
    hashed = hash_password(user_in.password) if user_in.password else None
    user = User(
        email=user_in.email,
        full_name=user_in.full_name,
        role=user_in.role,
        organization_id=org_id,
        hashed_password=hashed,
    )
    db.add(user)
    db.flush()
    audit.record(
        db,
        organization_id=org_id,
        actor=current_user,
        action="user.added",
        resource_type="user",
        resource_id=user.id,
        metadata={"role": user.role.value, "email": user.email},
    )
    db.commit()
    db.refresh(user)
    return UserRead.model_validate(user)


class UserRoleUpdate(BaseModel):
    role: UserRole


@router.patch("/{org_id}/users/{user_id}/role", response_model=UserRead)
def update_user_role(
    org_id: str,
    user_id: str,
    payload: UserRoleUpdate,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update a user's role within the organization. Admin only."""
    if current_user.role != UserRole.ADMIN or current_user.organization_id != org_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can change user roles.",
        )
    user = db.scalar(
        select(User).where(User.id == user_id, User.organization_id == org_id)
    )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )
    old_role = user.role.value if hasattr(user.role, "value") else str(user.role)
    user.role = payload.role
    audit.record(
        db,
        organization_id=org_id,
        actor=current_user,
        action="user.role_changed",
        resource_type="user",
        resource_id=user.id,
        metadata={"old_role": old_role, "new_role": payload.role.value},
    )
    db.commit()
    db.refresh(user)
    return UserRead.model_validate(user)


# Backwards-compatible alias for other route modules
require_role = __import__("app.api.deps", fromlist=["require_role"]).require_role
