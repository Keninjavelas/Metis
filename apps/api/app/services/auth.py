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

import bcrypt
import jwt
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import User


# ------------------ JWT secret (dev-stable) ------------------

_JWT_SECRET_FILE = ".metis_jwt_secret"


def _load_or_create_jwt_secret() -> str:
    if settings.jwt_secret:
        return settings.jwt_secret
    try:
        with open(_JWT_SECRET_FILE, "r", encoding="utf-8") as fh:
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

def create_access_token(*, user: User) -> str:
    secret = _load_or_create_jwt_secret()
    now = datetime.now(UTC)
    payload = {
        "sub": user.id,
        "email": user.email,
        "role": user.role.value if hasattr(user.role, "value") else str(user.role),
        "org": user.organization_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.jwt_access_token_minutes)).timestamp()),
    }
    return jwt.encode(payload, secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict | None:
    secret = _load_or_create_jwt_secret()
    try:
        return jwt.decode(token, secret, algorithms=[settings.jwt_algorithm])
    except jwt.PyJWTError:
        return None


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
