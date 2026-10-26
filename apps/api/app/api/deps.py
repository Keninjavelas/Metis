"""FastAPI dependencies: authentication, org scoping, audit context."""
from __future__ import annotations

from datetime import UTC, datetime

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.db.session import get_db
from app.models.entities import Organization, Project, User, UserRole, UserSession, WorkflowRun
from app.services.auth import decode_access_token

bearer_scheme = HTTPBearer(auto_error=False)


def _as_utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def _session_from_credentials(
    creds: HTTPAuthorizationCredentials | None,
    db: Session,
) -> UserSession | None:
    if creds is None or creds.scheme.lower() != "bearer" or not creds.credentials:
        return None
    payload = decode_access_token(creds.credentials)
    if payload is None:
        return None
    jti = payload.get("jti")
    user_id = payload.get("sub")
    if not jti or not user_id:
        return None
    session = db.scalar(select(UserSession).where(UserSession.token_jti == jti))
    if session is None or session.user_id != user_id:
        return None
    if not session.is_active or session.revoked_at is not None:
        return None
    if _as_utc(session.expires_at) <= datetime.now(UTC):
        session.is_active = False
        db.commit()
        return None
    return session


def get_current_session(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> UserSession:
    """Resolve and validate the server-side session behind a bearer token."""
    session = _session_from_credentials(creds, db)
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return session


def get_current_user(
    session: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the authenticated user from a validated JWT session."""
    user = db.get(User, session.user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive.",
        )
    return user


def get_optional_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    """Resolve the user when a valid token is present, otherwise return None."""
    session = _session_from_credentials(creds, db)
    if session is None:
        return None
    user = db.get(User, session.user_id)
    if user is None or not user.is_active:
        return None
    return user


def require_role(allowed_roles: list[UserRole]):
    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Requires one of: {[r.value for r in allowed_roles]}",
            )
        return current_user

    return role_checker


def require_platform_admin(
    current_user: User = Depends(get_current_user),
) -> User:
    """Cross-account reads need an explicit allowlist, not an organization role.

    Signup grants ADMIN inside the creator's own organization, so that role says
    nothing about platform-wide access.
    """
    if current_user.email.strip().lower() not in settings.platform_admin_set:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires a platform administrator account.",
        )
    return current_user


# ------------------ Organization-scoped resources ------------------

def get_user_organization(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Organization:
    org = db.get(Organization, user.organization_id)
    if org is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User is not associated with a valid organization.",
        )
    return org


def get_project_for_user(
    project_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Project:
    """Fetch a project only if it belongs to the user's organization."""
    project = db.scalar(
        select(Project)
        .options(
            selectinload(Project.workflow_runs).selectinload(WorkflowRun.agent_outputs),
            selectinload(Project.workflow_runs).selectinload(WorkflowRun.artifacts),
        )
        .where(Project.id == project_id, Project.organization_id == user.organization_id)
    )
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found.",
        )
    return project


def get_workflow_run_for_user(
    run_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WorkflowRun:
    run = db.scalar(
        select(WorkflowRun)
        .options(selectinload(WorkflowRun.agent_outputs), selectinload(WorkflowRun.artifacts))
        .join(Project, WorkflowRun.project_id == Project.id)
        .where(WorkflowRun.id == run_id, Project.organization_id == user.organization_id)
    )
    if run is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workflow run not found.",
        )
    return run


def get_artifact_for_user(
    artifact_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from app.models.entities import Artifact
    artifact = db.scalar(
        select(Artifact)
        .join(WorkflowRun, Artifact.workflow_run_id == WorkflowRun.id)
        .join(Project, WorkflowRun.project_id == Project.id)
        .where(Artifact.id == artifact_id, Project.organization_id == user.organization_id)
    )
    if artifact is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Artifact not found.",
        )
    return artifact
