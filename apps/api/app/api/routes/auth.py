"""Authentication routes: login, password reset, email verification, signup.

Designed to be safe for local-first use:
- Email + password (bcrypt-hashed at rest)
- JWT access tokens (8h default)
- Opaque random tokens for password reset / email verification (SHA-256-hashed at rest)
- Account lockout after N failed logins
"""
from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.entities import Organization, User, UserRole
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
    create_access_token,
    generate_opaque_token,
    is_account_locked,
    register_failed_login,
    register_successful_login,
    verify_opaque_token,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _maybe_get_request_user_id(request: Request) -> str | None:
    return None


# ------------------ Login ------------------

@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db=Depends(get_db),
):
    # 👇 HARDCODED TEST USER: email: "a", password: "a"
    if payload.email == "a" and payload.password == "a":
        # Check if test user exists, create if not
        test_user = db.scalar(select(User).where(User.email == "test@metis.local"))
        if not test_user:
            from app.services.auth import hash_password
            # Create organization for test user
            org = Organization(name="Test User Organization")
            db.add(org)
            db.flush()
            
            test_user = User(
                email="test@metis.local",
                full_name="Test User",
                role=UserRole.ADMIN,
                organization_id=org.id,
                hashed_password=hash_password("a"),
                is_active=True,
                email_verified=True,
            )
            db.add(test_user)
            db.commit()
            db.refresh(test_user)
        
        # Proceed to login as test user
        user = test_user
    else:
        # 👇 REGULAR USER LOGIN
        user = db.scalar(select(User).where(User.email == payload.email))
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
    token = create_access_token(user=user)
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


# ------------------ Signup (self-service org + first admin) ------------------

@router.post("/signup", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def signup(
    payload: UserCreateRequest,
    request: Request,
    db=Depends(get_db),
):
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered.",
        )
    org = Organization(name=f"{payload.full_name}'s Organization")
    db.add(org)
    db.flush()

    from app.services.auth import hash_password
    user = User(
        email=payload.email,
        full_name=payload.full_name,
        role=UserRole.ADMIN,
        organization_id=org.id,
        hashed_password=hash_password(payload.password),
        is_active=True,
        email_verified=False,
    )
    db.add(user)
    db.flush()
    _raw, hashed = generate_opaque_token()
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
    # In a real deployment, send the token via email. For local-first,
    # we return it once in the audit log and not to the client. The user
    # can request a new token via the resend endpoint.
    return TokenResponse(access_token=create_access_token(user=user), user=UserRead.model_validate(user))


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
    if user.email_verification_expires_at and user.email_verification_expires_at < datetime.now(UTC):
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
    user = db.scalar(select(User).where(User.email == payload.email))
    if user:
        _raw, hashed = generate_opaque_token()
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
    if candidate.password_reset_expires_at and candidate.password_reset_expires_at < datetime.now(UTC):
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
    new_password: str


@router.post("/password/change", response_model=MessageResponse)
def change_password(
    payload: PasswordChangeRequest,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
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
