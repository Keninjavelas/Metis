"""Authentication routes: login, password reset, email verification, signup.

Designed to be safe for local-first use:
- Email + password (bcrypt-hashed at rest)
- JWT access tokens (8h default)
- Opaque random tokens for password reset / email verification (SHA-256-hashed at rest)
- Account lockout after N failed logins
"""
from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import get_current_session, get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.entities import Organization, User, UserRole, UserSession
from app.schemas.api import (
    EmailVerificationConfirm,
    LoginRequest,
    MessageResponse,
    PasswordResetConfirm,
    PasswordResetRequest,
    TokenResponse,
    UserCreateRequest,
    UserRead,
)
from app.services import audit
from app.services.auth import (
    generate_opaque_token,
    is_account_locked,
    issue_session_token,
    register_failed_login,
    register_successful_login,
    revoke_user_sessions,
    verify_opaque_token,
    verify_password,
)
from app.services.email import send_email

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])


def _maybe_get_request_user_id(request: Request) -> str | None:
    return None


def _client_meta(request: Request) -> tuple[str | None, str | None]:
    client = request.client
    return (client.host if client else None, request.headers.get("user-agent"))


def _verification_email_body(token: str) -> str:
    link = f"{settings.frontend_url}/login/callback?verify={token}"
    return (
        "Welcome to Metis.\n\n"
        f"Verify your email address by opening: {link}\n\n"
        f"Or paste this token into the verification form: {token}\n"
    )


def _reset_email_body(token: str) -> str:
    link = f"{settings.frontend_url}/login?reset={token}"
    return (
        "A password reset was requested for your Metis account.\n\n"
        f"Reset your password here: {link}\n\n"
        f"Or paste this token into the reset form: {token}\n\n"
        "If you did not request this, you can ignore this message."
    )


# ------------------ Login ------------------

@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db=Depends(get_db),
):
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if not user:
        # Constant-time-ish: still hash to avoid timing oracle
        from app.services.auth import hash_password
        try:
            verify_password(payload.password, hash_password("not-a-real-user"))
        except Exception:
            pass
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive. Contact an admin.",
        )
    if is_account_locked(user):
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail="Account temporarily locked due to repeated failed logins.",
        )
    if not user.hashed_password or not verify_password(payload.password, user.hashed_password):
        register_failed_login(db, user)
        audit.record(
            db,
            organization_id=user.organization_id,
            actor=user,
            action="auth.login_failed",
            resource_type="user",
            resource_id=user.id,
            request=request,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    register_successful_login(db, user)
    client = request.client
    token = issue_session_token(
        db,
        user=user,
        ip_address=client.host if client else None,
        user_agent=request.headers.get("user-agent"),
    )
    audit.record(
        db,
        organization_id=user.organization_id,
        actor=user,
        action="auth.login",
        resource_type="user",
        resource_id=user.id,
        request=request,
    )
    db.commit()
    return TokenResponse(access_token=token, user=UserRead.model_validate(user))


# ------------------ Logout ------------------

@router.post("/logout", response_model=MessageResponse)
def logout(
    request: Request,
    db=Depends(get_db),
    session=Depends(get_current_session),
    current_user: User = Depends(get_current_user),
):
    session.is_active = False
    session.revoked_at = datetime.now(UTC)
    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="auth.logout",
        resource_type="user",
        resource_id=current_user.id,
        request=request,
    )
    db.commit()
    return MessageResponse(message="Signed out.")


# ------------------ Signup (self-service org + first admin) ------------------

@router.post("/signup", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def signup(
    payload: UserCreateRequest,
    request: Request,
    db=Depends(get_db),
):
    email = payload.email.strip().lower()
    full_name = payload.full_name.strip()
    existing = db.scalar(select(User).where(User.email == email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered.",
        )
    org = Organization(name=f"{full_name}'s Organization")
    db.add(org)
    db.flush()

    from app.services.auth import hash_password
    user = User(
        email=email,
        full_name=full_name,
        role=UserRole.ADMIN,
        organization_id=org.id,
        hashed_password=hash_password(payload.password),
        is_active=True,
        email_verified=False,
    )
    db.add(user)
    db.flush()
    raw_verification, hashed = generate_opaque_token()
    user.email_verification_token_hash = hashed
    user.email_verification_expires_at = datetime.now(UTC) + timedelta(
        minutes=settings.email_verification_token_minutes
    )
    audit.record(
        db,
        organization_id=org.id,
        actor=user,
        action="auth.signup",
        resource_type="user",
        resource_id=user.id,
        request=request,
    )
    audit.record(
        db,
        organization_id=org.id,
        actor=user,
        action="auth.email_verification_sent",
        resource_type="user",
        resource_id=user.id,
        request=request,
    )
    db.commit()
    db.refresh(user)
    if not send_email(
        to=user.email,
        subject="Verify your Metis email address",
        body=_verification_email_body(raw_verification),
    ):
        if settings.app_env == "production":
            logger.error("Verification email could not be delivered to %s.", user.email)
        else:
            # Local-first installs have no SMTP; expose the token at WARNING so
            # it is visible with the default logging configuration.
            logger.warning(
                "Email verification token for %s (SMTP not configured): %s",
                user.email,
                raw_verification,
            )
    ip_address, user_agent = _client_meta(request)
    token = issue_session_token(
        db,
        user=user,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    return TokenResponse(access_token=token, user=UserRead.model_validate(user))


# ------------------ Email verification ------------------

@router.post("/verify-email", response_model=MessageResponse)
def verify_email(
    payload: EmailVerificationConfirm,
    request: Request,
    db=Depends(get_db),
):
    user = db.scalar(
        select(User).where(User.email_verification_token_hash.is_not(None))
    )
    # Walk all users with a token (we expect very few). Cheap enough for MVP.
    if user is None or not verify_opaque_token(payload.token, user.email_verification_token_hash):
        for u in db.scalars(select(User).where(User.email_verification_token_hash.is_not(None))).all():
            if verify_opaque_token(payload.token, u.email_verification_token_hash):
                user = u
                break
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired token.",
        )
    if user.email_verification_expires_at and user.email_verification_expires_at.replace(
        tzinfo=user.email_verification_expires_at.tzinfo or UTC
    ) < datetime.now(UTC):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Token has expired.",
        )
    user.email_verified = True
    user.email_verification_token_hash = None
    user.email_verification_expires_at = None
    audit.record(
        db,
        organization_id=user.organization_id,
        actor=user,
        action="auth.email_verified",
        resource_type="user",
        resource_id=user.id,
        request=request,
    )
    db.commit()
    return MessageResponse(message="Email verified.")


# ------------------ Password reset ------------------

@router.post("/password/reset/request", response_model=MessageResponse)
def request_password_reset(
    payload: PasswordResetRequest,
    request: Request,
    db=Depends(get_db),
):
    """Always returns the same message regardless of whether the email is
    known, to avoid leaking which emails are registered.
    """
    user = db.scalar(select(User).where(User.email == payload.email.strip().lower()))
    if user:
        raw_reset, hashed = generate_opaque_token()
        user.password_reset_token_hash = hashed
        user.password_reset_expires_at = datetime.now(UTC) + timedelta(
            minutes=settings.password_reset_token_minutes
        )
        audit.record(
            db,
            organization_id=user.organization_id,
            actor=user,
            action="auth.password_reset_requested",
            resource_type="user",
            resource_id=user.id,
            request=request,
        )
        db.commit()
        if not send_email(
            to=user.email,
            subject="Reset your Metis password",
            body=_reset_email_body(raw_reset),
        ):
            if settings.app_env == "production":
                logger.error("Password reset email could not be delivered to %s.", user.email)
            else:
                logger.warning(
                    "Password reset token for %s (SMTP not configured): %s",
                    user.email,
                    raw_reset,
                )
    return MessageResponse(
        message="If that email is registered, a reset link has been sent."
    )


@router.post("/password/reset/confirm", response_model=MessageResponse)
def confirm_password_reset(
    payload: PasswordResetConfirm,
    request: Request,
    db=Depends(get_db),
):
    candidate = None
    for u in db.scalars(
        select(User).where(User.password_reset_token_hash.is_not(None))
    ).all():
        if verify_opaque_token(payload.token, u.password_reset_token_hash):
            candidate = u
            break
    if candidate is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired token.",
        )
    if candidate.password_reset_expires_at and candidate.password_reset_expires_at.replace(
        tzinfo=candidate.password_reset_expires_at.tzinfo or UTC
    ) < datetime.now(UTC):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Token has expired.",
        )
    from app.services.auth import hash_password
    candidate.hashed_password = hash_password(payload.new_password)
    candidate.password_reset_token_hash = None
    candidate.password_reset_expires_at = None
    candidate.failed_login_attempts = 0
    candidate.locked_until = None
    revoked = revoke_user_sessions(db, user_id=candidate.id)
    logger.info("Revoked %s sessions after password reset for %s", revoked, candidate.email)
    audit.record(
        db,
        organization_id=candidate.organization_id,
        actor=candidate,
        action="auth.password_reset_completed",
        resource_type="user",
        resource_id=candidate.id,
        request=request,
    )
    db.commit()
    return MessageResponse(message="Password updated.")


# ------------------ Password change (authenticated) ------------------

class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)


@router.post("/password/change", response_model=MessageResponse)
def change_password(
    payload: PasswordChangeRequest,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
    session: UserSession = Depends(get_current_session),
):
    """Change password for the currently authenticated user."""
    if not current_user.hashed_password or not verify_password(
        payload.current_password, current_user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    from app.services.auth import hash_password
    current_user.hashed_password = hash_password(payload.new_password)
    revoke_user_sessions(db, user_id=current_user.id, except_jti=session.token_jti)
    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="auth.password_changed",
        resource_type="user",
        resource_id=current_user.id,
        request=request,
    )
    db.commit()
    return MessageResponse(message="Password updated.")


# ------------------ Me ------------------

@router.get("/me", response_model=UserRead)
def me(current_user: User = Depends(get_current_user)):
    return UserRead.model_validate(current_user)
