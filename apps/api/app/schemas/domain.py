from pydantic import BaseModel, Field


class RequirementsExtraction(BaseModel):
    functional_requirements: list[str] = Field(default_factory=list)
    non_functional_requirements: list[str] = Field(default_factory=list)
    constraints: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    stakeholders: list[str] = Field(default_factory=list)


class ServiceDefinition(BaseModel):
    name: str
    responsibility: str


class ArchitectureOutput(BaseModel):
    services: list[ServiceDefinition] = Field(default_factory=list)
    datastores: list[str] = Field(default_factory=list)
    apis: list[str] = Field(default_factory=list)
    deployment_model: str
    scaling_strategy: str


class RiskItem(BaseModel):
    title: str
    category: str
    severity: str
    mitigation: str


class RiskOutput(BaseModel):
    risks: list[RiskItem] = Field(default_factory=list)


class ComplianceFrameworkOutput(BaseModel):
    name: str
    controls: list[str] = Field(default_factory=list)
    gaps: list[str] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)


class ComplianceOutput(BaseModel):
    frameworks: list[ComplianceFrameworkOutput] = Field(default_factory=list)


class DeliveryPlanOutput(BaseModel):
    epics: list[str] = Field(default_factory=list)
    stories: list[str] = Field(default_factory=list)
    tasks: list[str] = Field(default_factory=list)
