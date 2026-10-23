import ipaddress
import logging
from datetime import UTC, datetime
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.entities import ProviderConfiguration, User, UserRole
from app.schemas.api import ProviderCreate, ProviderRead
from app.services import audit, entitlements
from app.services.encryption import encrypt
from app.services.llm import ProviderResolver

router = APIRouter(prefix="/providers", tags=["providers"])
logger = logging.getLogger(__name__)


def _validate_endpoint_url(raw: str | None) -> str | None:
    """Reject outbound targets that could reach cloud metadata or unsafe schemes."""
    if raw is None:
        return None
    value = raw.strip()
    if not value:
        return None
    parsed = urlparse(value)
    if parsed.scheme not in {"http", "https"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Endpoint URL must use http or https.",
        )
    if parsed.username or parsed.password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Endpoint URL must not contain credentials.",
        )
    host = (parsed.hostname or "").lower()
    if not host:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Endpoint URL must include a host.",
        )
    if host == "metadata.google.internal" or host.endswith(".internal"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Endpoint URL host is not allowed.",
        )
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        ip = None
    if ip is not None and (ip.is_link_local or ip.is_multicast or ip.is_unspecified or ip.is_reserved):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Endpoint URL host is not allowed.",
        )
    is_loopback = host == "localhost" or (ip is not None and ip.is_loopback)
    if settings.app_env == "production" and parsed.scheme != "https" and not is_loopback:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Endpoint URL must use https in production.",
        )
    return value


def _to_read(p: ProviderConfiguration) -> ProviderRead:
    return ProviderRead(
        id=p.id,
        organization_id=p.organization_id,
        provider_type=p.provider_type,
        provider_name=p.provider_name,
        endpoint_url=p.endpoint_url,
        model_name=p.model_name,
        is_configured=bool(p.encrypted_api_key),
        last_used_at=p.last_used_at,
        last_rotated_at=p.last_rotated_at,
        created_at=p.created_at,
        updated_at=p.updated_at,
    )


@router.get("", response_model=list[ProviderRead])
def list_providers(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List providers owned by the caller's organization plus the
    built-in system/deterministic providers (organization_id is null)."""
    rows = db.scalars(
        select(ProviderConfiguration)
        .where(
            (ProviderConfiguration.organization_id == current_user.organization_id)
            | (ProviderConfiguration.organization_id.is_(None))
        )
        .order_by(ProviderConfiguration.created_at.desc())
    ).all()
    return [_to_read(p) for p in rows]


@router.post("", response_model=ProviderRead, status_code=status.HTTP_201_CREATED)
def create_provider(
    payload: ProviderCreate,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role not in {UserRole.ADMIN, UserRole.ARCHITECT}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires admin or architect role.",
        )
    if payload.provider_type == "byok":
        # Enforce subscription tier
        from app.models.entities import Organization
        org = db.get(Organization, current_user.organization_id)
        entitlements.enforce(db, org=org, feature="byok_allowed")

    endpoint_url = _validate_endpoint_url(payload.endpoint_url)

    existing = db.scalar(
        select(ProviderConfiguration).where(
            ProviderConfiguration.organization_id == current_user.organization_id,
            ProviderConfiguration.provider_name == payload.provider_name,
        )
    )
    if existing:
        db.delete(existing)
        db.flush()

    config = ProviderConfiguration(
        organization_id=current_user.organization_id,
        provider_type=payload.provider_type,
        provider_name=payload.provider_name,
        endpoint_url=endpoint_url,
        model_name=payload.model_name,
        encrypted_api_key=encrypt(payload.api_key) if payload.api_key else None,
        last_rotated_at=datetime.now(UTC) if payload.api_key else None,
    )
    db.add(config)
    db.flush()
    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="provider.created",
        resource_type="provider",
        resource_id=config.id,
        request=request,
        metadata={"provider_name": config.provider_name, "has_key": bool(config.encrypted_api_key)},
    )
    db.commit()
    db.refresh(config)
    return _to_read(config)


@router.delete("/{provider_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_provider(
    provider_id: str,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admins can remove providers.",
        )
    config = db.scalar(
        select(ProviderConfiguration).where(
            ProviderConfiguration.id == provider_id,
            ProviderConfiguration.organization_id == current_user.organization_id,
        )
    )
    if not config:
        raise HTTPException(status_code=404, detail="Provider not found")
    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="provider.deleted",
        resource_type="provider",
        resource_id=config.id,
        request=request,
    )
    db.delete(config)
    db.commit()


@router.post("/test")
async def test_provider(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role not in {UserRole.ADMIN, UserRole.ARCHITECT}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires admin or architect role.",
        )
    resolver = ProviderResolver(db, organization_id=current_user.organization_id)
    provider = resolver.resolve()
    try:
        reachable, detail = await provider.check_connection()
    except Exception as exc:
        logger.warning("Provider connection test failed: %s", exc)
        return {
            "status": "error",
            "provider_name": provider.provider_name,
            "detail": "Could not reach the provider endpoint.",
        }
    return {
        "status": "reachable" if reachable else "error",
        "provider_name": provider.provider_name,
        "detail": detail,
    }
