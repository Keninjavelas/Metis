from __future__ import annotations

from datetime import UTC, datetime
from enum import Enum
from uuid import uuid4

from sqlalchemy import DateTime, ForeignKey, String, Enum as SQLEnum, Float
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import JSON, Text

from app.db.session import Base


class SubscriptionTier(str, Enum):
    STARTER = "starter"
    TEAM = "team"
    ENTERPRISE = "enterprise"


class UserRole(str, Enum):
    ADMIN = "admin"
    ARCHITECT = "architect"
    REVIEWER = "reviewer"
    VIEWER = "viewer"


def new_id() -> str:
    return str(uuid4())


class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(255))
    subscription_tier: Mapped[SubscriptionTier] = mapped_column(
        SQLEnum(SubscriptionTier), default=SubscriptionTier.STARTER
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    users: Mapped[list[User]] = relationship(back_populates="organization", cascade="all, delete-orphan")
    projects: Mapped[list[Project]] = relationship(back_populates="organization", cascade="all, delete-orphan")


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(255))
    hashed_password: Mapped[str | None] = mapped_column(String(255), nullable=True)
    role: Mapped[UserRole] = mapped_column(SQLEnum(UserRole), default=UserRole.VIEWER)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    organization: Mapped[Organization] = relationship(back_populates="users")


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
    cost_breakdown: Mapped[dict | None] = mapped_column(JSON, nullable=True) # {aws: ..., azure: ..., gcp: ...}
    
    # Threat Modeling & ADRs (Feature 4 & 5)
    threat_model: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    adrs: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)
    alternatives: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True) # Feature 2
    
    # Observability fields
    provider_used: Mapped[str | None] = mapped_column(String(120), nullable=True)
    total_tokens: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    estimated_cost_usd: Mapped[dict | None] = mapped_column(JSON, nullable=True) # Store as {"total": 0.05, "currency": "USD"}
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


class AgentOutput(Base):
    __tablename__ = "agent_outputs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    workflow_run_id: Mapped[str] = mapped_column(ForeignKey("workflow_runs.id"), index=True)
    agent_name: Mapped[str] = mapped_column(String(120))
    json_output: Mapped[dict] = mapped_column(JSON)
    
    # Observability fields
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
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))

    workflow_run: Mapped[WorkflowRun] = relationship(back_populates="artifacts")


class ProviderConfiguration(Base):
    __tablename__ = "provider_configurations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    provider_type: Mapped[str] = mapped_column(String(40))  # deterministic, system, byok, local
    provider_name: Mapped[str] = mapped_column(String(120)) # openai, gemini, anthropic, ollama, generic
    endpoint_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    model_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    encrypted_api_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), 
        default=lambda: datetime.now(UTC), 
        onupdate=lambda: datetime.now(UTC)
    )
