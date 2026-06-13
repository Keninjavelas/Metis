"""Session Security API.

Provides session management for authenticated users:
  - View active sessions
  - Revoke individual sessions
  - Admin: view/terminate sessions for other users in the same org
"""
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import User, UserRole, UserSession
from app.schemas.api import UserSessionRead

router = APIRouter(prefix="/sessions", tags=["sessions"])


@router.get("", response_model=list[UserSessionRead])
def list_my_sessions(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all sessions for the authenticated user."""
    sessions = db.scalars(
        select(UserSession)
        .where(UserSession.user_id == current_user.id)
        .order_by(UserSession.created_at.desc())
    ).all()
    return [UserSessionRead.model_validate(s) for s in sessions]


@router.post("/{session_id}/revoke")
def revoke_session(
    session_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Revoke a session. Users can only revoke their own sessions unless admin."""
    session = db.scalar(
        select(UserSession).where(UserSession.id == session_id)
    )
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    # Non-admins can only revoke their own sessions
    if session.user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Cannot revoke other users' sessions.")

    # Admins can revoke sessions within their organization
    if session.user_id != current_user.id:
        session_user = db.get(User, session.user_id)
        if not session_user or session_user.organization_id != current_user.organization_id:
            raise HTTPException(status_code=403, detail="Cannot revoke sessions outside your organization.")

    session.is_active = False
    session.revoked_at = datetime.now(UTC)
    db.commit()
    return {"message": "Session revoked.", "session_id": session_id}


@router.post("/revoke-all")
def revoke_all_sessions(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Revoke all active sessions for the current user (sign out everywhere)."""
    now = datetime.now(UTC)
    sessions = db.scalars(
        select(UserSession).where(
            UserSession.user_id == current_user.id,
            UserSession.is_active == True,
        )
    ).all()
    for session in sessions:
        session.is_active = False
        session.revoked_at = now
    db.commit()
    return {"message": f"Revoked {len(sessions)} sessions.", "count": len(sessions)}


@router.get("/by-user/{user_id}", response_model=list[UserSessionRead])
def list_user_sessions(
    user_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Admin: view sessions for a specific user in the same org."""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin only.")

    target_user = db.scalar(
        select(User).where(
            User.id == user_id,
            User.organization_id == current_user.organization_id,
        )
    )
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found.")

    sessions = db.scalars(
        select(UserSession)
        .where(UserSession.user_id == user_id)
        .order_by(UserSession.created_at.desc())
    ).all()
    return [UserSessionRead.model_validate(s) for s in sessions]
