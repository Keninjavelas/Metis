import os

from cryptography.fernet import Fernet


def get_encryption_key() -> bytes:
    key = os.environ.get("METIS_ENCRYPTION_KEY")
    if not key:
        # For local MVP development, we will auto-generate or use a fallback file
        # In a real production setup, this would strictly fail if absent
        fallback_path = ".encryption_key"
        if os.path.exists(fallback_path):
            with open(fallback_path, "rb") as f:
                key = f.read().decode("utf-8")
        else:
            key = Fernet.generate_key().decode("utf-8")
            with open(fallback_path, "wb") as f:
                f.write(key.encode("utf-8"))
    return key.encode("utf-8")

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
