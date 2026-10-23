import os

from cryptography.fernet import Fernet

from app.core.config import settings


def get_encryption_key() -> bytes:
    key = os.environ.get("METIS_ENCRYPTION_KEY")
    if not key:
        if settings.app_env == "production":
            raise RuntimeError(
                "METIS_ENCRYPTION_KEY is required in production so stored provider "
                "credentials can be decrypted after restarts and across replicas."
            )
        fallback_path = ".encryption_key"
        if os.path.exists(fallback_path):
            with open(fallback_path, "rb") as f:
                key = f.read().decode("utf-8")
        else:
            key = Fernet.generate_key().decode("utf-8")
            with open(fallback_path, "wb") as f:
                f.write(key.encode("utf-8"))

    encoded = key.strip().encode("utf-8")
    try:
        Fernet(encoded)
    except (ValueError, TypeError) as exc:
        raise RuntimeError(
            "METIS_ENCRYPTION_KEY is not a valid Fernet key. Generate one with "
            "`python -c \"from cryptography.fernet import Fernet; "
            "print(Fernet.generate_key().decode())\"`."
        ) from exc
    return encoded

def encrypt(text: str | None) -> str | None:
    if not text:
        return None
    f = Fernet(get_encryption_key())
    return f.encrypt(text.encode("utf-8")).decode("utf-8")

def decrypt(encrypted_text: str | None) -> str | None:
    if not encrypted_text:
        return None
    f = Fernet(get_encryption_key())
    return f.decrypt(encrypted_text.encode("utf-8")).decode("utf-8")
