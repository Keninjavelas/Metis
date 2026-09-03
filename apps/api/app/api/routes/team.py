from datetime import UTC, datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import select

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import Organization, User, UserRole, TIER_LIMITS
from app.services import audit, entitlements
from app.services.auth import hash_password

router = APIRouter(prefix="/api/team", tags=["team"])
legacy_router = APIRouter(prefix="/team", tags=["team"])



class InviteUserRequest(BaseModel):
    email: EmailStr
    role: str = "member"
    full_name: Optional[str] = None


def map_role(role_str: str) -> UserRole:
    normalized = role_str.lower().strip()
    if normalized == "admin":
        return UserRole.ADMIN
    elif normalized in ("member", "architect"):
        return UserRole.ARCHITECT
    elif normalized == "reviewer":
        return UserRole.REVIEWER
    elif normalized == "viewer":
        return UserRole.VIEWER
    else:
        return UserRole.VIEWER


@router.get("/members")
def get_team_members(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get all team members for current user's organization with seat limits."""
    org = db.get(Organization, current_user.organization_id)
    if not org:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found.",
        )

    users = db.scalars(
        select(User)
        .where(User.organization_id == current_user.organization_id)
        .order_by(User.created_at.asc())
    ).all()

    tier_info = TIER_LIMITS.get(org.subscription_tier, {})
    max_seats = tier_info.get("max_users", 5)

    members_data = []
    for u in users:
        # Status determination: Pending if no password/unverified, else Active
        member_status = "Pending" if (u.hashed_password is None or not u.email_verified) else "Active"
        members_data.append({
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name or u.email.split("@")[0].capitalize(),
            "role": u.role.value if hasattr(u.role, "value") else str(u.role),
            "status": member_status,
            "is_active": u.is_active,
            "created_at": u.created_at.isoformat() if u.created_at else datetime.now(UTC).isoformat(),
        })

    return {
        "members": members_data,
        "seats_used": len(users),
        "max_seats": max_seats,
        "subscription_tier": org.subscription_tier.value if hasattr(org.subscription_tier, "value") else str(org.subscription_tier),
    }


@router.post("/invite", status_code=status.HTTP_201_CREATED)
def invite_team_member(
    invite_in: InviteUserRequest,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Invite a new team member to the organization."""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can invite team members.",
        )

    org = db.get(Organization, current_user.organization_id)
    if not org:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found.",
        )

    # Check seat limits
    try:
        entitlements.check_user_limit(db, org)
    except HTTPException as e:
        raise e

    # Check if user already exists
    existing = db.scalar(select(User).where(User.email == invite_in.email))
    if existing:
        if existing.organization_id == current_user.organization_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="User is already a member of this team.",
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="User email is registered under another organization.",
            )

    user_role = map_role(invite_in.role)
    full_name = invite_in.full_name or invite_in.email.split("@")[0].replace(".", " ").capitalize()

    new_user = User(
        email=invite_in.email,
        full_name=full_name,
        role=user_role,
        organization_id=org.id,
        is_active=True,
        email_verified=False,
    )
    db.add(new_user)
    
    audit.record(
        db,
        organization_id=org.id,
        actor=current_user,
        action="team.user_invited",
        resource_type="user",
        resource_id=new_user.id,
        metadata={"invited_email": invite_in.email, "role": user_role.value},
    )

    db.commit()
    db.refresh(new_user)

    invite_url = f"/login?invite_token=inv_{new_user.id}&email={new_user.email}"

    return {
        "message": f"Invitation sent to {invite_in.email}.",
        "user": {
            "id": new_user.id,
            "email": new_user.email,
            "full_name": new_user.full_name,
            "role": new_user.role.value,
            "status": "Pending",
            "created_at": new_user.created_at.isoformat() if new_user.created_at else datetime.now(UTC).isoformat(),
        },
        "invite_url": invite_url
    }


@router.delete("/{user_id}")
def remove_team_member(
    user_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Remove a team member or revoke an invitation."""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can remove team members.",
        )

    target_user = db.get(User, user_id)
    if not target_user or target_user.organization_id != current_user.organization_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team member not found.",
        )

    # Prevent removing yourself if you are an admin
    if target_user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot remove yourself from the team.",
        )

    db.delete(target_user)

    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="team.user_removed",
        resource_type="user",
        resource_id=user_id,
        metadata={"removed_email": target_user.email},
    )

    db.commit()
    return {"message": f"User {target_user.email} removed from team."}


# Bind legacy routes (/team/...) to same handlers
legacy_router.add_api_route("/members", get_team_members, methods=["GET"])
legacy_router.add_api_route("/invite", invite_team_member, methods=["POST"], status_code=status.HTTP_201_CREATED)
legacy_router.add_api_route("/{user_id}", remove_team_member, methods=["DELETE"])

