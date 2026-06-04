from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str = "sqlite:///./data/metis.db"
    redis_url: str = "redis://localhost:6379/0"
    artifact_storage_mode: str = "local"
    artifact_dir: str = "./data/artifacts"
    llm_provider: str = "deterministic"
    openai_api_key: str | None = None
    anthropic_api_key: str | None = None
    gemini_api_key: str | None = None
    ollama_base_url: str = "http://localhost:11434"
    minio_endpoint: str = "localhost:9000"
    minio_access_key: str = "metis"
    minio_secret_key: str = "metis123"
    minio_bucket: str = "metis-artifacts"
    minio_secure: bool = False
    workflow_execution_mode: str = "inline"
    provider_fallback: bool = True
    allowed_origins: list[str] = Field(default_factory=lambda: ["http://localhost:3000"])

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def artifact_directory(self) -> Path:
        return Path(self.artifact_dir).resolve()

    @field_validator("allowed_origins", mode="before")
    @classmethod
    def split_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value


settings = Settings()
