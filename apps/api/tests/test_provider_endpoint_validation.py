from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.models.entities import Organization, ProviderConfiguration, User, UserRole
from app.services.llm import OpenAIProvider


def _seed_admin(db) -> User:
    org = Organization(name=f"Provider Org {uuid4()}")
    db.add(org)
    db.flush()
    user = User(
        email=f"admin-{uuid4()}@provider.local",
        full_name="Provider Admin",
        role=UserRole.ADMIN,
        organization_id=org.id,
        hashed_password="unused",
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _client(db, user) -> TestClient:
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: user
    return TestClient(app)


@pytest.mark.parametrize(
    "endpoint_url",
    [
        "file:///etc/passwd",
        "https://user:pass@api.openai.com/v1",
        "https://169.254.169.254/latest/meta-data",
        "http://169.254.169.254/latest/meta-data",
        "https://metadata.google.internal/computeMetadata/v1",
        "https://something.internal/v1",
        "https://224.0.0.1/v1",
    ],
)
def test_provider_endpoint_url_rejects_unsafe_targets(db, endpoint_url):
    user = _seed_admin(db)
    client = _client(db, user)
    response = client.post(
        "/providers",
        json={
            "provider_type": "byok",
            "provider_name": f"unsafe-{uuid4()}",
            "endpoint_url": endpoint_url,
            "api_key": "test-key",
        },
    )
    assert response.status_code == 400
    app.dependency_overrides.clear()


def test_provider_endpoint_url_accepts_public_and_local_targets(db, monkeypatch):
    monkeypatch.setattr(settings, "app_env", "development")
    user = _seed_admin(db)
    client = _client(db, user)

    public = client.post(
        "/providers",
        json={
            "provider_type": "byok",
            "provider_name": f"openai-{uuid4()}",
            "endpoint_url": "https://api.openai.com/v1/chat/completions",
            "api_key": "test-key",
        },
    )
    assert public.status_code == 201
    assert public.json()["endpoint_url"] == "https://api.openai.com/v1/chat/completions"

    local = client.post(
        "/providers",
        json={
            "provider_type": "byok",
            "provider_name": f"ollama-{uuid4()}",
            "endpoint_url": "http://localhost:11434",
        },
    )
    assert local.status_code == 201
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_openai_connection_check_requires_a_key(monkeypatch):
    monkeypatch.setattr(settings, "openai_api_key", None)
    provider = OpenAIProvider(config=ProviderConfiguration(provider_name="openai", provider_type="byok"))
    reachable, detail = await provider.check_connection()
    assert reachable is False
    assert "API key" in detail


@pytest.mark.asyncio
async def test_openai_connection_check_reports_http_failure(monkeypatch):
    provider = OpenAIProvider(
        config=ProviderConfiguration(
            provider_name="openai",
            provider_type="byok",
            encrypted_api_key=None,
        )
    )
    provider.runtime_api_key = "test-key"
    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=MagicMock(status_code=401))):
        reachable, detail = await provider.check_connection()
    assert reachable is False
    assert "401" in detail
    assert "test-key" not in detail


@pytest.mark.asyncio
async def test_openai_connection_check_success():
    provider = OpenAIProvider(config=ProviderConfiguration(provider_name="openai", provider_type="byok"))
    provider.runtime_api_key = "test-key"
    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=MagicMock(status_code=200))):
        reachable, _ = await provider.check_connection()
    assert reachable is True
