"""FastAPI dependencies: authentication, org scoping, audit context."""
from __future__ import annotations

from datetime import UTC, datetime

from fastapi import Depends, Header, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.db.session import get_db
from app.models.entities import Organization, Project, User, UserRole, WorkflowRun
from app.services.auth import decode_access_token

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the authenticated user from a JWT bearer token.

    For local development without auth configured, falls back to the first
    active admin in the database. This preserves the existing demo flow.
    """
    if creds is not None and creds.scheme.lower() == "bearer" and creds.credentials:
        payload = decode_access_token(creds.credentials)
        if payload is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired token.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        user = db.get(User, payload.get("sub"))
        if user is None or not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found or inactive.",
            )
        return user

    # Dev fallback: only in development. In production, unauthenticated
    # requests MUST receive a 401.
    if settings.app_env != "development":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.scalar(
        select(User)
        .options(selectinload(User.organization))
        .where(User.role == UserRole.ADMIN, User.is_active == True)  # noqa: E712
        .order_by(User.created_at)
    )
    if user:
        return user

    # No users at all — bootstrap the system admin (mirrors old behavior)
    org = db.scalar(select(Organization))
    if not org:
        org = Organization(name="Default Organization")
        db.add(org)
        db.commit()
        db.refresh(org)
    from app.services.auth import hash_password
    user = User(
        email="admin@metis.local",
        full_name="System Admin",
        role=UserRole.ADMIN,
        organization_id=org.id,
        hashed_password=hash_password("ChangeMe123!"),
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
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
