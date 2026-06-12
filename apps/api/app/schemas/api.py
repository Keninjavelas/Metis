from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field, model_validator


class SubscriptionTier(str, Enum):
    STARTER = "starter"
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
    status: str
    is_demo: bool
    summary: str | None
    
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
    provider_type: str
    provider_name: str
    endpoint_url: str | None = None
    model_name: str | None = None
    is_configured: bool
    created_at: datetime
    updated_at: datetime
