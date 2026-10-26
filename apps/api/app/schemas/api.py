from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.config import settings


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


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    full_name: str
    role: UserRole
    organization_id: str
    created_at: datetime
    is_platform_admin: bool = False

    @model_validator(mode="after")
    def resolve_platform_admin(self) -> "UserRead":
        # An organization ADMIN role is earned by signing up; platform ownership
        # is only ever granted by the allowlist.
        self.is_platform_admin = self.email.strip().lower() in settings.platform_admin_set
        return self


class OrganizationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    subscription_tier: SubscriptionTier
    created_at: datetime
    users: list[UserRead] = Field(default_factory=list)


class AgentOutputRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    agent_name: str
    json_output: dict
    execution_time_ms: dict | None = None
    token_count: dict | None = None
    created_at: datetime


class ArtifactRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    artifact_type: str
    file_name: str
    file_path: str
    content_type: str
    storage_url: str | None
    created_at: datetime
    download_url: str | None = None

    @model_validator(mode="after")
    def set_download_url(self) -> "ArtifactRead":
        self.download_url = f"/artifacts/{self.id}/download"
        return self


class WorkflowRunRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    project_id: str
    version: int = 1
    label: str | None = None
    status: str
    is_demo: bool
    summary: str | None = None
    
    # Advanced Assessment Scores
    health_score: int | None = None
    security_score: int | None = None
    scalability_score: int | None = None
    reliability_score: int | None = None
    cost_efficiency_score: int | None = None
    maintainability_score: int | None = None
    
    # Cost Estimation
    estimated_monthly_cost: float | None = None
    estimated_annual_cost: float | None = None
    cost_breakdown: dict | None = None
    
    # Advanced Data
    threat_model: dict | None = None
    adrs: list[dict] | None = None
    alternatives: list[dict] | None = None
    
    provider_used: str | None = None
    total_tokens: dict | None = None
    estimated_cost_usd: dict | None = None
    execution_time_ms: dict | None = None
    prompt_version: str | None = None
    pattern_library_version: str | None = None
    workflow_version: str | None = None
    started_at: datetime
    completed_at: datetime | None
    agent_outputs: list[AgentOutputRead] = Field(default_factory=list)
    artifacts: list[ArtifactRead] = Field(default_factory=list)


class ProjectRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    organization_id: str
    name: str
    description: str
    source_text: str
    source_filename: str | None
    frameworks: list[str]
    is_demo: bool
    demo_scenario_id: str | None
    created_at: datetime
    workflow_runs: list[WorkflowRunRead] = Field(default_factory=list)


class DashboardSummary(BaseModel):
    total_projects: int
    total_runs: int
    total_artifacts: int
    recent_projects: list[ProjectRead]

class ProviderCreate(BaseModel):
    provider_type: str
    provider_name: str
    endpoint_url: str | None = None
    model_name: str | None = None
    api_key: str | None = None

class ProviderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    organization_id: str | None = None
    provider_type: str
    provider_name: str
    endpoint_url: str | None = None
    model_name: str | None = None
    is_configured: bool
    last_used_at: datetime | None = None
    last_rotated_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


# ------------------ Auth ------------------

class UserCreateRequest(BaseModel):
    email: str
    full_name: str
    password: str
    role: UserRole = UserRole.VIEWER


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserRead


class PasswordResetRequest(BaseModel):
    email: str


class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str


class EmailVerificationConfirm(BaseModel):
    token: str


class MessageResponse(BaseModel):
    message: str


# ------------------ Audit ------------------

class AuditEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    organization_id: str
    actor_user_id: str | None
    actor_email: str | None
    action: str
    resource_type: str
    resource_id: str | None
    ip_address: str | None
    user_agent: str | None
    metadata_json: dict | None = Field(default=None, alias="metadata_json", validation_alias="metadata_json")
    created_at: datetime


# ------------------ Versioning ------------------

class VersionDiffSummary(BaseModel):
    added_services: list[str] = Field(default_factory=list)
    removed_services: list[str] = Field(default_factory=list)
    score_changes: dict[str, dict[str, int | None]] = Field(default_factory=dict)
    cost_change_usd: float | None = None
    threats_added: int = 0
    threats_removed: int = 0


class VersionDiffResponse(BaseModel):
    from_version: int
    to_version: int
    from_run_id: str
    to_run_id: str
    diff: VersionDiffSummary


# ------------------ Usage / entitlements ------------------

class UsageSummary(BaseModel):
    organization_id: str
    period: str
    projects: int
    workflow_runs: int
    artifacts: int
    storage_bytes: int
    api_calls: int


class EntitlementCheck(BaseModel):
    feature: str
    allowed: bool
    limit: int | None = None
    current: int | None = None
    tier: str


# ------------------ Governance / Reviews ------------------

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


class ReviewCommentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    review_id: str
    author_id: str
    decision: ReviewDecision | None = None
    body: str
    created_at: datetime


class ReviewCommentCreate(BaseModel):
    body: str
    decision: ReviewDecision | None = None


class ArchitectureReviewRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    organization_id: str
    workflow_run_id: str
    project_id: str
    status: ReviewStatus
    submitted_by: str | None = None
    submitted_at: datetime | None = None
    reviewer_id: str | None = None
    assigned_at: datetime | None = None
    decided_at: datetime | None = None
    decided_by: str | None = None
    decision_notes: str | None = None
    superseded_by: str | None = None
    supersedes: str | None = None
    created_at: datetime
    updated_at: datetime
    comments: list[ReviewCommentRead] = Field(default_factory=list)


class ArchitectureReviewCreate(BaseModel):
    workflow_run_id: str
    project_id: str


class ReviewSubmit(BaseModel):
    reviewer_id: str | None = None


class ReviewDecisionPayload(BaseModel):
    decision: ReviewDecision
    body: str


class ReviewAssign(BaseModel):
    reviewer_id: str


# ------------------ Pattern Library ------------------

class ArchitecturePatternRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    organization_id: str
    name: str
    description: str
    category: str
    tags: list[str]
    pattern_data: dict
    is_approved: bool
    approved_by: str | None = None
    approved_at: datetime | None = None
    created_by: str | None = None
    created_at: datetime
    updated_at: datetime


class ArchitecturePatternCreate(BaseModel):
    name: str
    description: str = ""
    category: str
    tags: list[str] = Field(default_factory=list)
    pattern_data: dict


# ------------------ Session Management ------------------

class UserSessionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    device_info: str | None = None
    ip_address: str | None = None
    is_active: bool
    created_at: datetime
    expires_at: datetime
    revoked_at: datetime | None = None
