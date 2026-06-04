from pathlib import Path

import boto3
from botocore.client import Config

from app.core.config import settings


class StorageService:
    def __init__(self) -> None:
        self.mode = settings.artifact_storage_mode
        self.bucket = settings.minio_bucket
        self._client = None
        if self.mode == "minio":
            self._client = boto3.client(
                "s3",
                endpoint_url=f"http{'s' if settings.minio_secure else ''}://{settings.minio_endpoint}",
                aws_access_key_id=settings.minio_access_key,
                aws_secret_access_key=settings.minio_secret_key,
                config=Config(signature_version="s3v4"),
                region_name="us-east-1",
            )

    def ensure_bucket(self) -> None:
        if not self._client:
            return
        try:
            existing = [item["Name"] for item in self._client.list_buckets().get("Buckets", [])]
            if self.bucket not in existing:
                self._client.create_bucket(Bucket=self.bucket)
        except Exception:
            return

    def upload(self, file_path: Path, key: str) -> str | None:
        if not self._client:
            return None
        try:
            self.ensure_bucket()
            self._client.upload_file(str(file_path), self.bucket, key)
            protocol = "https" if settings.minio_secure else "http"
            return f"{protocol}://{settings.minio_endpoint}/{self.bucket}/{key}"
        except Exception:
            return None
