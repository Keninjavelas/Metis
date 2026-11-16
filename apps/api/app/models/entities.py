from __future__ import annotations

from datetime import UTC, datetime
from enum import Enum
from uuid import uuid4

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, String
from sqlalchemy import Enum as SQLEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import JSON, Text

from app.db.session import Base


class SubscriptionTier(str, Enum):
    STARTER = "starter"
    PRO = "pro"
    TEAM = "team"
    ENTERPRISE = "enterprise"


class UserRole(str, Enum):
    ADMIN = "admin"
    ARCHITECT = "architect"
    REVIEWER = "reviewer"
    VIEWER = "viewer"


class ReviewStatus(str, Enum):
    DRAFT = "draft"
    SUBMITTED = "submitted"
    IN_REVIEW = "in_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    CHANGES_REQUESTED = "changes_requested"
    SUPERSEDED = "superseded"
    ARCHIVED = "archived"


class ReviewDecision(str, Enum):
    APPROVE = "approve"
    REJECT = "reject"
    REQUEST_CHANGES = "request_changes"
    COMMENT = "comment"


class PluginStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


# ------------------ Tier capability table ------------------

# Per-tier enforcement used by the entitlement engine. Limits are checked
# before actions that would push the org over a limit.
TIER_LIMITS: dict[SubscriptionTier, dict[str, int | bool]] = {
    SubscriptionTier.STARTER: {
        "max_users": 1,
        "max_projects": 10,
        "max_workflow_runs_per_project": 5,
        "max_monte_carlo_runs_per_month": 10,
        "max_guardian_scans_per_month": 2,
        "byok_allowed": True,
        "governance": False,
        "sso": False,
        "knowledge_search": False,
        "audit_retention_days": 30,
    },
    SubscriptionTier.PRO: {
        "max_users": 5,
        "max_projects": 100,
        "max_workflow_runs_per_project": 100,
        "max_monte_carlo_runs_per_month": 250,
        "max_guardian_scans_per_month": 30,
        "byok_allowed": True,
        "governance": False,
        "sso": False,
        "knowledge_search": True,
        "audit_retention_days": 90,
    },
    SubscriptionTier.TEAM: {
        "max_users": 15,
        "max_projects": 500,
        "max_workflow_runs_per_project": 500,
        "max_monte_carlo_runs_per_month": 1_000,
        "max_guardian_scans_per_month": 250,
        "byok_allowed": True,
        "governance": True,
        "sso": False,
        "knowledge_search": True,
        "audit_retention_days": 180,
    },
    SubscriptionTier.ENTERPRISE: {
        "max_users": 10_000,
        "max_projects": 10_000,
        "max_workflow_runs_per_project": 10_000,
        "max_monte_carlo_runs_per_month": 10_000,
        "max_guardian_scans_per_month": 10_000,
        "byok_allowed": True,
        "governance": True,
        "sso": True,
        "knowledge_search": True,
        "audit_retention_days": 2_555,  # 7 years
    },
}


def new_id() -> str:
    return str(uuid4())


class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(255))
    subscription_tier: Mapped[SubscriptionTier] = mapped_column(
        SQLEnum(SubscriptionTier), default=SubscriptionTier.STARTER
    )
    # Set by scripts/seed_guests.py: the ledger must not report a demo tenant as a customer.
    is_seeded: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    # Auth & verification flags
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    users: Mapped[list[User]] = relationship(back_populates="organization", cascade="all, delete-orphan")
    projects: Mapped[list[Project]] = relationship(back_populates="organization", cascade="all, delete-orphan")
    audit_events: Mapped[list[AuditEvent]] = relationship(
        back_populates="organization", cascade="all, delete-orphan"
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(255))
    hashed_password: Mapped[str | None] = mapped_column(String(255), nullable=True)
    role: Mapped[UserRole] = mapped_column(SQLEnum(UserRole), default=UserRole.VIEWER)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)

    # Account state
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1")
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    failed_login_attempts: Mapped[int] = mapped_column(default=0, server_default="0")
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Password reset & email verification tokens (hashed at rest)
    password_reset_token_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    password_reset_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    email_verification_token_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    email_verification_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    organization: Mapped[Organization] = relationship(back_populates="users")
    identities: Mapped[list[Identity]] = relationship(back_populates="user", cascade="all, delete-orphan")


class Identity(Base):
    """Stores multiple authentication provider identities linked to a single user."""
    __tablename__ = "identities"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    provider: Mapped[str] = mapped_column(String(40), index=True)  # e.g., google, github, local
    provider_user_id: Mapped[str] = mapped_column(String(255), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    user: Mapped[User] = relationship(back_populates="identities")

    __table_args__ = (
        Index("ix_identities_provider_user", "provider", "provider_user_id", unique=True),
    )


class KnowledgeChunk(Base):
    """Stores embeddings of approved architectures and ADRs for Organization-wide RAG."""
    __tablename__ = "knowledge_chunks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), index=True)
    resource_type: Mapped[str] = mapped_column(String(50)) # "adr", "architecture", "risk"
    content: Mapped[str] = mapped_column(Text)
    
    # Store embedding as JSON for local SQLite compatibility. 
    # In a pure Postgres prod environment, this would be pgvector.sqlalchemy.Vector
    embedding: Mapped[list[float] | None] = mapped_column(JSON, nullable=True)
    
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    organization: Mapped[Organization] = relationship()
    project: Mapped[Project] = relationship()


# ------------------ Audit logging ------------------

class AuditEvent(Base):
    """Append-only audit trail. Used to answer 'who did what when' for
    enterprise procurement and security reviews. Never updated; only
    inserted.
    """
    __tablename__ = "audit_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    actor_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    actor_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    action: Mapped[str] = mapped_column(String(80), index=True)  # e.g. project.created
    resource_type: Mapped[str] = mapped_column(String(80), index=True)  # e.g. project
    resource_id: Mapped[str | None] = mapped_column(String(36), index=True, nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(255), nullable=True)
    metadata_json: Mapped[dict | None] = mapped_column("metadata", JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), index=True)

    organization: Mapped[Organization] = relationship(back_populates="audit_events")

    __table_args__ = (
        Index("ix_audit_org_action_time", "organization_id", "action", "created_at"),
    )


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    description: Mapped[str] = mapped_column(Text, default="")
    source_text: Mapped[str] = mapped_column(Text)
    source_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    frameworks: Mapped[list[str]] = mapped_column(JSON, default=list)
    is_demo: Mapped[bool] = mapped_column(default=False)
    demo_scenario_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Soft-archive: when set, project is archived but not deleted (data retention support)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    organization: Mapped[Organization] = relationship(back_populates="projects")
    workflow_runs: Mapped[list[WorkflowRun]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="desc(WorkflowRun.started_at)",
    )


class WorkflowRun(Base):
    __tablename__ = "workflow_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), index=True)
    # Versioning: monotonically increasing version per project, starting at 1.
    version: Mapped[int] = mapped_column(default=1)
    # Optional human label for "v1 / v2 / v3" style.
    label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    status: Mapped[str] = mapped_column(String(40), default="running")
    is_demo: Mapped[bool] = mapped_column(default=False)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Advanced Assessment Scores (Feature 1)
    health_score: Mapped[int | None] = mapped_column(nullable=True)
    security_score: Mapped[int | None] = mapped_column(nullable=True)
    scalability_score: Mapped[int | None] = mapped_column(nullable=True)
    reliability_score: Mapped[int | None] = mapped_column(nullable=True)
    cost_efficiency_score: Mapped[int | None] = mapped_column(nullable=True)
    maintainability_score: Mapped[int | None] = mapped_column(nullable=True)

    # Cost Estimation (Feature 3)
    estimated_monthly_cost: Mapped[float | None] = mapped_column(Float, nullable=True)
    estimated_annual_cost: Mapped[float | None] = mapped_column(Float, nullable=True)
    cost_breakdown: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    # Threat Modeling & ADRs (Feature 4 & 5)
    threat_model: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    adrs: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)
    alternatives: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)

    # External tracker links (e.g. Jira tickets created from this run)
    integration_links: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)

    # Observability fields
    provider_used: Mapped[str | None] = mapped_column(String(120), nullable=True)
    total_tokens: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    estimated_cost_usd: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    execution_time_ms: Mapped[int | None] = mapped_column(JSON, nullable=True)

    # Versioning fields
    prompt_version: Mapped[str | None] = mapped_column(String(40), nullable=True)
    pattern_library_version: Mapped[str | None] = mapped_column(String(40), nullable=True)
    workflow_version: Mapped[str | None] = mapped_column(String(40), nullable=True)

    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    project: Mapped[Project] = relationship(back_populates="workflow_runs")
    agent_outputs: Mapped[list[AgentOutput]] = relationship(
        back_populates="workflow_run",
        cascade="all, delete-orphan",
        order_by="AgentOutput.created_at",
    )
    artifacts: Mapped[list[Artifact]] = relationship(
        back_populates="workflow_run",
        cascade="all, delete-orphan",
        order_by="Artifact.created_at",
    )

    __table_args__ = (
        Index("ix_workflow_runs_project_version", "project_id", "version", unique=True),
    )


class AgentOutput(Base):
    __tablename__ = "agent_outputs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    workflow_run_id: Mapped[str] = mapped_column(ForeignKey("workflow_runs.id"), index=True)
    agent_name: Mapped[str] = mapped_column(String(120))
    json_output: Mapped[dict] = mapped_column(JSON)

    execution_time_ms: Mapped[int | None] = mapped_column(JSON, nullable=True)
    token_count: Mapped[int | None] = mapped_column(JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    workflow_run: Mapped[WorkflowRun] = relationship(back_populates="agent_outputs")


class Artifact(Base):
    __tablename__ = "artifacts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    workflow_run_id: Mapped[str] = mapped_column(ForeignKey("workflow_runs.id"), index=True)
    artifact_type: Mapped[str] = mapped_column(String(40))
    file_name: Mapped[str] = mapped_column(String(255))
    file_path: Mapped[str] = mapped_column(Text)
    content_type: Mapped[str] = mapped_column(String(120))
    storage_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Byte size for usage metering
    size_bytes: Mapped[int | None] = mapped_column(nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    workflow_run: Mapped[WorkflowRun] = relationship(back_populates="artifacts")


class ProviderConfiguration(Base):
    __tablename__ = "provider_configurations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    # Per-tenant isolation: each org has its own provider configs.
    organization_id: Mapped[str | None] = mapped_column(ForeignKey("organizations.id"), nullable=True, index=True)
    provider_type: Mapped[str] = mapped_column(String(40))  # deterministic, system, byok, local
    provider_name: Mapped[str] = mapped_column(String(120))
    endpoint_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    model_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    encrypted_api_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_valid: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1")
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Key rotation tracking for BYOK security
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_rotated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
    )


# ------------------ Usage metering ------------------

class UsageRecord(Base):
    """Counters for subscription billing. One row per (org, period, metric).
    Metric names: "projects", "workflow_runs", "artifacts", "storage_bytes", "api_calls".
    """
    __tablename__ = "usage_records"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    period: Mapped[str] = mapped_column(String(20), index=True)  # e.g. "2026-06"
    metric: Mapped[str] = mapped_column(String(40), index=True)
    value: Mapped[float] = mapped_column(default=0)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    __table_args__ = (
        Index("ix_usage_org_period_metric", "organization_id", "period", "metric", unique=True),
    )


# ------------------ Governance & Review Workflow ------------------

class ArchitectureReview(Base):
    """Architecture review workflow tied to a specific workflow run.
    Tracks the approval lifecycle: draft → submitted → in_review → approved/rejected.
    """
    __tablename__ = "architecture_reviews"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    workflow_run_id: Mapped[str] = mapped_column(ForeignKey("workflow_runs.id"), index=True)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), index=True)

    status: Mapped[ReviewStatus] = mapped_column(
        SQLEnum(ReviewStatus), default=ReviewStatus.DRAFT, index=True
    )
    # Who submitted for review
    submitted_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Assigned reviewer(s)
    reviewer_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    assigned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Final decision
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    decided_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    decision_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Supersession chain
    superseded_by: Mapped[str | None] = mapped_column(ForeignKey("architecture_reviews.id"), nullable=True)
    supersedes: Mapped[str | None] = mapped_column(ForeignKey("architecture_reviews.id"), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
    )

    workflow_run: Mapped[WorkflowRun] = relationship(foreign_keys=[workflow_run_id])
    project: Mapped[Project] = relationship(foreign_keys=[project_id])
    submitter: Mapped[User | None] = relationship(foreign_keys=[submitted_by])
    reviewer: Mapped[User | None] = relationship(foreign_keys=[reviewer_id])
    decider: Mapped[User | None] = relationship(foreign_keys=[decided_by])
    comments: Mapped[list[ReviewComment]] = relationship(
        back_populates="review",
        cascade="all, delete-orphan",
        order_by="desc(ReviewComment.created_at)",
    )

    __table_args__ = (
        Index("ix_review_org_status", "organization_id", "status"),
    )


class ReviewComment(Base):
    """Individual comment on an architecture review. Immutable once created."""
    __tablename__ = "review_comments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    review_id: Mapped[str] = mapped_column(ForeignKey("architecture_reviews.id"), index=True)
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    decision: Mapped[ReviewDecision | None] = mapped_column(SQLEnum(ReviewDecision), nullable=True)
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    review: Mapped[ArchitectureReview] = relationship(back_populates="comments")
    author: Mapped[User] = relationship(foreign_keys=[author_id])


# ------------------ Architecture Pattern Library ------------------

class ArchitecturePattern(Base):
    """Reusable reference architectures, golden templates, and compliance patterns."""
    __tablename__ = "architecture_patterns"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    description: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String(40))  # reference, security, compliance, deployment
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    # The actual pattern content (services, datastores, APIs, etc.)
    pattern_data: Mapped[dict] = mapped_column(JSON)
    # Approval state
    is_approved: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    approved_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    created_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
    )

    __table_args__ = (
        Index("ix_pattern_org_category", "organization_id", "category"),
    )


# ------------------ Session Management ------------------

class UserSession(Base):
    """Active JWT sessions for device/session management."""
    __tablename__ = "user_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    token_jti: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    device_info: Mapped[str | None] = mapped_column(String(255), nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship(foreign_keys=[user_id])


# ------------------ Quality Benchmarking ------------------

class GuardianSettings(Base):
    __tablename__ = "guardian_settings"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    organization_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("organizations.id"), unique=True, index=True
    )
    frequency: Mapped[str] = mapped_column(String(20), default="daily")
    run_time: Mapped[str] = mapped_column(String(5), default="02:00")
    require_approval: Mapped[bool] = mapped_column(Boolean, default=True)
    slack_webhook_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_status: Mapped[str | None] = mapped_column(String(255), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), onupdate=lambda: datetime.now(UTC)
    )


class BenchmarkRun(Base):
    """Execution results for the Architecture Quality Center."""
    __tablename__ = "benchmark_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    organization_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("organizations.id"), nullable=True, index=True
    )
    scenario_id: Mapped[str] = mapped_column(String(100), index=True)
    provider: Mapped[str] = mapped_column(String(50))
    
    # Granular rubric scores (0.0 to 1.0)
    scores: Mapped[dict] = mapped_column(JSON, default=dict)
    total_score: Mapped[float] = mapped_column(Float, default=0.0)
    
    # LLM evaluator justification
    reasoning: Mapped[dict] = mapped_column(JSON, default=dict)
    
    regression_detected: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    
    # Links back to what was actually generated
    workflow_run_id: Mapped[str | None] = mapped_column(String(36), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))


# ------------------ Community Plugins & Read-Only Snapshots ------------------

class Plugin(Base):
    """Community-contributed YAML connectors and plugins."""
    __tablename__ = "plugins"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(255), index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    yaml_config: Mapped[str] = mapped_column(Text)
    author_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    author_name: Mapped[str] = mapped_column(String(255), default="Community Contributor")
    category: Mapped[str] = mapped_column(String(100), default="Infrastructure", index=True)
    status: Mapped[PluginStatus] = mapped_column(
        SQLEnum(PluginStatus),
        default=PluginStatus.PENDING,
        index=True,
    )
    download_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
    )

    author: Mapped[User | None] = relationship(foreign_keys=[author_id])


class ArchitectureSnapshot(Base):
    """Public read-only snapshots of architectures for instant sharing."""
    __tablename__ = "architecture_snapshots"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), index=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[str] = mapped_column(Text, default="")
    architecture_json: Mapped[dict] = mapped_column(JSON, default=dict)
    cost_breakdown: Mapped[dict] = mapped_column(JSON, default=dict)
    cost_monthly: Mapped[float | None] = mapped_column(Float, nullable=True)
    metis_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    risk_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    project: Mapped[Project] = relationship(foreign_keys=[project_id])



# ------------------ Telemetry Events ------------------

class TelemetryEvent(Base):
    """Platform-level usage events for the admin analytics dashboard."""
    __tablename__ = "telemetry_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    event_name: Mapped[str] = mapped_column(String(120), index=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    organization_id: Mapped[str | None] = mapped_column(ForeignKey("organizations.id"), nullable=True, index=True)
    metadata_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), index=True)


# ------------------ User Feedback ------------------

class UserFeedback(Base):
    """In-app feedback submissions from users."""
    __tablename__ = "user_feedback"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    type: Mapped[str] = mapped_column(String(80))       # e.g. "bug", "feature_request", "general"
    description: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(40), default="open")  # open, in_progress, resolved
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))
