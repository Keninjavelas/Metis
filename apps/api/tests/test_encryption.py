import pytest
from cryptography.fernet import Fernet

from app.core.config import settings
from app.services.encryption import decrypt, encrypt, get_encryption_key


def test_production_requires_encryption_key(monkeypatch):
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.delenv("METIS_ENCRYPTION_KEY", raising=False)
    with pytest.raises(RuntimeError, match="METIS_ENCRYPTION_KEY is required"):
        get_encryption_key()


def test_invalid_encryption_key_is_rejected(monkeypatch):
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setenv("METIS_ENCRYPTION_KEY", "not-a-fernet-key")
    with pytest.raises(RuntimeError, match="not a valid Fernet key"):
        get_encryption_key()


def test_valid_key_round_trips(monkeypatch):
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setenv("METIS_ENCRYPTION_KEY", Fernet.generate_key().decode())
    ciphertext = encrypt("provider-secret")
    assert ciphertext != "provider-secret"
    assert decrypt(ciphertext) == "provider-secret"
