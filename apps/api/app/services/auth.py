"""Authentication & password security services.

- bcrypt password hashing
- JWT access tokens
- random opaque tokens for password reset / email verification (hashed at rest)
- account lockout on repeated failed logins
"""
from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from functools import lru_cache

import bcrypt
import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import User, UserSession

# ------------------ JWT secret (dev-stable) ------------------

_JWT_SECRET_FILE = ".metis_jwt_secret"
_JWT_SECRET_MIN_LENGTH = 32


@lru_cache(maxsize=1)
def _load_or_create_jwt_secret() -> str:
    if settings.jwt_secret:
        secret = settings.jwt_secret.strip()
        if settings.app_env == "production" and len(secret) < _JWT_SECRET_MIN_LENGTH:
            raise RuntimeError(
                f"JWT_SECRET must be at least {_JWT_SECRET_MIN_LENGTH} characters in production."
            )
        return secret
    if settings.app_env == "production":
        raise RuntimeError(
            "JWT_SECRET is required in production. Set it to a random value of at least "
            f"{_JWT_SECRET_MIN_LENGTH} characters."
        )
    try:
        with open(_JWT_SECRET_FILE, encoding="utf-8") as fh:
            secret = fh.read().strip()
            if secret:
                return secret
    except FileNotFoundError:
        pass
    secret = secrets.token_urlsafe(48)
    try:
        with open(_JWT_SECRET_FILE, "w", encoding="utf-8") as fh:
            fh.write(secret)
    except OSError:
        # Best effort — secrets module is the source of randomness either way.
        pass
    return secret


# ------------------ Password hashing ------------------

def hash_password(password: str) -> str:
    """Hash a password using bcrypt with a reasonable work factor."""
    if not password:
        raise ValueError("Password must not be empty")
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(password: str, hashed: str | None) -> bool:
    if not password or not hashed:
        return False
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except (ValueError, TypeError):
        return False


# ------------------ JWT ------------------

def create_access_token(*, user: User, jti: str, expires_at: datetime) -> str:
    secret = _load_or_create_jwt_secret()
    now = datetime.now(UTC)
    payload = {
        "sub": user.id,
        "email": user.email,
        "role": user.role.value if hasattr(user.role, "value") else str(user.role),
        "org": user.organization_id,
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    return jwt.encode(payload, secret, algorithm=settings.jwt_algorithm)


def issue_session_token(
    db: Session,
    *,
    user: User,
    ip_address: str | None = None,
    user_agent: str | None = None,
    device_info: str | None = None,
) -> str:
    """Create a server-side session record and return its signed JWT."""
    now = datetime.now(UTC)
    expires_at = now + timedelta(minutes=settings.jwt_access_token_minutes)
    jti = secrets.token_urlsafe(24)
    session = UserSession(
        user_id=user.id,
        token_jti=jti,
        device_info=device_info or (user_agent[:255] if user_agent else None),
        ip_address=ip_address,
        user_agent=user_agent,
        is_active=True,
        created_at=now,
        expires_at=expires_at,
    )
    db.add(session)
    db.commit()
    return create_access_token(user=user, jti=jti, expires_at=expires_at)


def revoke_user_sessions(db: Session, *, user_id: str, except_jti: str | None = None) -> int:
    query = select(UserSession).where(
        UserSession.user_id == user_id,
        UserSession.is_active == True,  # noqa: E712
    )
    sessions = db.scalars(query).all()
    now = datetime.now(UTC)
    revoked = 0
    for session in sessions:
        if except_jti and session.token_jti == except_jti:
            continue
        session.is_active = False
        session.revoked_at = now
        revoked += 1
    if revoked:
        db.commit()
    return revoked


def decode_access_token(token: str) -> dict | None:
    secret = _load_or_create_jwt_secret()
    try:
        return jwt.decode(token, secret, algorithms=[settings.jwt_algorithm])
    except jwt.PyJWTError:
        return None


def create_ws_ticket(*, user: User, project_id: str, expires_in_seconds: int = 60) -> str:
    """Short-lived, single-purpose credential for browser WebSocket connections.

    Browsers cannot set Authorization headers on WebSocket handshakes, so the
    client exchanges its bearer session for this narrowly scoped ticket.
    """
    secret = _load_or_create_jwt_secret()
    now = datetime.now(UTC)
    payload = {
        "sub": user.id,
        "org": user.organization_id,
        "project_id": project_id,
        "scope": "ws:collab",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=expires_in_seconds)).timestamp()),
    }
    return jwt.encode(payload, secret, algorithm=settings.jwt_algorithm)


def decode_ws_ticket(token: str, *, project_id: str) -> dict | None:
    payload = decode_access_token(token)
    if not payload or payload.get("scope") != "ws:collab":
        return None
    if payload.get("project_id") != project_id:
        return None
    return payload


# ------------------ Opaque tokens (password reset / email verification) ------------------

def generate_opaque_token() -> tuple[str, str]:
    """Return (raw_token, sha256_hash). The raw token is sent to the user
    in an email; only the hash is stored in the database.
    """
    raw = secrets.token_urlsafe(32)
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    return raw, digest


def verify_opaque_token(raw: str, expected_hash: str | None) -> bool:
    if not raw or not expected_hash:
        return False
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    return hmac.compare_digest(digest, expected_hash)


# ------------------ Account lockout ------------------

def is_account_locked(user: User) -> bool:
    if user.locked_until is None:
        return False
    # SQLAlchemy with SQLite strips tzinfo, so normalize before comparing.
    locked_until = user.locked_until
    if locked_until.tzinfo is None:
        locked_until = locked_until.replace(tzinfo=UTC)
    return locked_until > datetime.now(UTC)


def register_failed_login(db: Session, user: User) -> None:
    user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
    if user.failed_login_attempts >= settings.max_failed_login_attempts:
        user.locked_until = datetime.now(UTC) + timedelta(minutes=settings.account_lockout_minutes)
    db.add(user)
    db.commit()


def register_successful_login(db: Session, user: User) -> None:
    user.failed_login_attempts = 0
    user.locked_until = None
    user.last_login_at = datetime.now(UTC)
    db.add(user)
    db.commit()
