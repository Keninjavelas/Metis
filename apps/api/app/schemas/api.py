from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AgentOutputRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    agent_name: str
    json_output: dict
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
    summary: str | None
    started_at: datetime
    completed_at: datetime | None
    agent_outputs: list[AgentOutputRead] = Field(default_factory=list)
    artifacts: list[ArtifactRead] = Field(default_factory=list)


class ProjectRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: str
    source_text: str
    source_filename: str | None
    frameworks: list[str]
    created_at: datetime
    workflow_runs: list[WorkflowRunRead] = Field(default_factory=list)


class DashboardSummary(BaseModel):
    total_projects: int
    total_runs: int
    total_artifacts: int
    recent_projects: list[ProjectRead]
