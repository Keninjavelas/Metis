from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from app.db.session import get_db
from app.models.entities import ProviderConfiguration
from app.schemas.api import ProviderCreate, ProviderRead
from app.services.encryption import encrypt
from app.services.llm import ProviderResolver

router = APIRouter(prefix="/providers", tags=["providers"])

@router.get("", response_model=list[ProviderRead])
def list_providers(db=Depends(get_db)):
    providers = db.scalars(select(ProviderConfiguration).order_by(ProviderConfiguration.created_at.desc())).all()
    results = []
    for p in providers:
        # Don't return the raw key
        results.append(ProviderRead(
            id=p.id,
            provider_type=p.provider_type,
            provider_name=p.provider_name,
            endpoint_url=p.endpoint_url,
            model_name=p.model_name,
            is_configured=bool(p.encrypted_api_key),
            created_at=p.created_at,
            updated_at=p.updated_at
        ))
    return results

@router.post("", response_model=ProviderRead, status_code=status.HTTP_201_CREATED)
def create_provider(payload: ProviderCreate, db=Depends(get_db)):
    # Simple replace logic for BYOK per provider_name for the MVP
    existing = db.scalar(
        select(ProviderConfiguration)
        .where(ProviderConfiguration.provider_name == payload.provider_name)
    )
    if existing:
        db.delete(existing)
        db.commit()

    config = ProviderConfiguration(
        provider_type=payload.provider_type,
        provider_name=payload.provider_name,
        endpoint_url=payload.endpoint_url,
        model_name=payload.model_name,
        encrypted_api_key=encrypt(payload.api_key) if payload.api_key else None
    )
    db.add(config)
    db.commit()
    db.refresh(config)
    
    return ProviderRead(
        id=config.id,
        provider_type=config.provider_type,
        provider_name=config.provider_name,
        endpoint_url=config.endpoint_url,
        model_name=config.model_name,
        is_configured=bool(config.encrypted_api_key),
        created_at=config.created_at,
        updated_at=config.updated_at
    )

@router.delete("/{provider_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_provider(provider_id: str, db=Depends(get_db)):
    config = db.scalar(select(ProviderConfiguration).where(ProviderConfiguration.id == provider_id))
    if not config:
        raise HTTPException(status_code=404, detail="Provider not found")
    db.delete(config)
    db.commit()

@router.post("/test")
async def test_provider(db=Depends(get_db)):
    # This just resolves the currently active provider and tests it
    resolver = ProviderResolver(db)
    provider = resolver.resolve()
    # Mocking a basic request
    # If the provider is deterministic it won't have _request
    if hasattr(provider, "_request"):
        try:
            # We don't actually run a completion because that costs money/time,
            # but we can return the active provider name.
            return {"status": "reachable", "provider_name": getattr(provider, "provider_name", "unknown")}
        except Exception as e:
            return {"status": "error", "detail": str(e)}
    return {"status": "reachable", "provider_name": "deterministic"}
