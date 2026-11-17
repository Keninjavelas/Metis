import json
from pathlib import Path
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[2]
_ENV_FILE = BACKEND_ROOT / ".env"


def _parse_list(value: str | list[str]) -> list[str]:
    if isinstance(value, str):
        stripped = value.strip()
        if stripped.startswith("["):
            try:
                decoded = json.loads(stripped)
            except json.JSONDecodeError:
                pass
            else:
                return [item.strip() for item in decoded if item.strip()]
        return [item.strip() for item in stripped.split(",") if item.strip()]
    return value


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str = "sqlite:///./data/metis.db"
    redis_url: str = "redis://localhost:6379/0"
    artifact_storage_mode: str = "local"

    @field_validator("database_url", mode="before")
    @classmethod
    def validate_db_url(cls, v: str) -> str:
        if v.startswith("postgres://"):
            return v.replace("postgres://", "postgresql+psycopg://", 1)
        if v.startswith("postgresql://"):
            return v.replace("postgresql://", "postgresql+psycopg://", 1)
        return v

    @field_validator("database_url", mode="after")
    @classmethod
    def resolve_sqlite_path(cls, v: str) -> str:
        # Resolve relative SQLite paths against apps/api so the database does not
        # silently change depending on the directory uvicorn was started from.
        prefix = "sqlite:///"
        if v.startswith(prefix):
            raw = v[len(prefix):]
            if raw and raw != ":memory:" and not Path(raw).is_absolute():
                return f"{prefix}{(BACKEND_ROOT / raw).resolve().as_posix()}"
        return v
    artifact_dir: str = "./data/artifacts"
    llm_provider: str = "openai"
    openai_api_key: str | None = None
    anthropic_api_key: str | None = None
    gemini_api_key: str | None = None
    ollama_base_url: str = "http://localhost:11434"
    
    # Cost and token limits
    max_llm_calls_per_run: int = 50
    openai_cost_per_1k_tokens: float = 0.002
    anthropic_cost_per_1k_tokens: float = 0.003
    gemini_cost_per_1k_tokens: float = 0.001
    minio_endpoint: str = "localhost:9000"
    minio_access_key: str = "metis"
    minio_secret_key: str = "metis123"
    minio_bucket: str = "metis-artifacts"
    minio_secure: bool = False
    workflow_execution_mode: str = "inline"
    provider_fallback: bool = True
    enable_guardian_scheduler: bool = True
    # When true, deploys replay a labelled simulation instead of calling a
    # cloud provider. Intended for demos and air-gapped environments.
    simulation_mode_enabled: bool = False
    # Comma-separated in the environment; NoDecode keeps pydantic-settings
    # from trying to JSON-decode before split_origins runs.
    allowed_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["*"]
    )

    # ---- Auth / JWT (Phase A) ----
    # If unset, a stable local dev key is generated and persisted in
    # `.metis_jwt_secret` so dev restarts don't invalidate tokens.
    jwt_secret: str | None = None
    jwt_algorithm: str = "HS256"
    jwt_access_token_minutes: int = 60 * 8  # 8 hours
    password_reset_token_minutes: int = 60
    email_verification_token_minutes: int = 60 * 24

    # ---- Account security (Phase A) ----
    max_failed_login_attempts: int = 5
    account_lockout_minutes: int = 15

    # ---- Platform ownership ----
    # Signup makes every creator an ADMIN of their own organization, so the org
    # role can never gate cross-account reads. Only these emails may.
    platform_admin_emails: Annotated[list[str], NoDecode] = Field(default_factory=list)

    # ---- Transactional email (verification / password reset) ----
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from: str = "Metis <no-reply@metis.local>"
    smtp_starttls: bool = True

    # ---- Upload limits (Phase A) ----
    max_upload_mb: int = 25
    allowed_upload_extensions: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: [".pdf", ".docx", ".txt", ".md"]
    )

    # ---- Lemon Squeezy Payments ----
    lemonsqueezy_api_key: str | None = None
    lemonsqueezy_webhook_secret: str | None = None
    lemonsqueezy_store_id: str | None = None
    lemonsqueezy_pro_product_id: str | None = None
    lemonsqueezy_team_product_id: str | None = None
    lemonsqueezy_pro_variant_id: str | None = None
    lemonsqueezy_team_variant_id: str | None = None

    # ---- Direct Single-QR UPI Billing (server-side only; NEVER commit real VPA) ----
    upi_vpa: str | None = None
    upi_merchant_name: str = "Metis"
    upi_pro_amount_inr: int = 665
    upi_team_amount_inr: int = 2375

    # ---- Jira integration ----
    # Only these hosts may be targeted, which prevents SSRF against internal
    # services. Entries starting with "." match subdomains; others match exactly.
    jira_allowed_hosts: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: [".atlassian.net"]
    )

    # ---- GitHub remediation PRs (Guardian) ----
    # When set, Guardian opens a real pull request with the proposed Terraform.
    # Otherwise the proposal is saved as a local draft artifact.
    github_remediation_token: str | None = None
    github_remediation_repo: str | None = None  # "owner/repo"
    github_remediation_base_branch: str = "main"

    # ---- Trust proxy for X-Forwarded-For (Phase A) ----
    trust_proxy_headers: bool = False

    # ---- Backups (Phase A) ----
    backup_dir: str = "./data/backups"

    # ---- OAuth / SSO (Phase C) ----
    frontend_url: str = "http://localhost:3000"
    backend_url: str = "http://localhost:8000"
    google_client_id: str | None = None
    google_client_secret: str | None = None
    github_client_id: str | None = None
    github_client_secret: str | None = None

    model_config = SettingsConfigDict(
        env_file=str(_ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Guardian settings
    guardian_interval_hours: int = 24
    guardian_max_input_tokens: int = 1000

    @property
    def artifact_directory(self) -> Path:
        path = Path(self.artifact_dir)
        return (path if path.is_absolute() else BACKEND_ROOT / path).resolve()

    @property
    def backup_directory(self) -> Path:
        path = Path(self.backup_dir)
        return (path if path.is_absolute() else BACKEND_ROOT / path).resolve()

    @field_validator(
        "allowed_origins",
        "allowed_upload_extensions",
        "jira_allowed_hosts",
        "platform_admin_emails",
        mode="before",
    )
    @classmethod
    def split_list_values(cls, value: str | list[str]) -> list[str]:
        return _parse_list(value)

    @property
    def platform_admin_set(self) -> set[str]:
        return {email.strip().lower() for email in self.platform_admin_emails if email.strip()}


settings = Settings()
