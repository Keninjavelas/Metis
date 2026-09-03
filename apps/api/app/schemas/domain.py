from typing import Any

from pydantic import BaseModel, Field


class RequirementsExtraction(BaseModel):
    functional_requirements: list[str] = Field(default_factory=list)
    non_functional_requirements: list[str] = Field(default_factory=list)
    constraints: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    stakeholders: list[str] = Field(default_factory=list)


class DomainPattern(BaseModel):
    name: str
    description: str
    required_components: list[str] = Field(default_factory=list)


class PatternSelectionOutput(BaseModel):
    patterns: list[DomainPattern] = Field(default_factory=list)
    reasoning: str


class ServiceDefinition(BaseModel):
    name: str
    responsibility: str


class ArchitectureOutput(BaseModel):
    services: list[Any] = Field(default_factory=list)
    datastores: list[Any] = Field(default_factory=list)
    apis: list[Any] = Field(default_factory=list)
    deployment_model: str = "container"
    scaling_strategy: str = "Horizontal scaling with auto-scaling"
    infrastructure_provider: str = "aws"


class RiskItem(BaseModel):
    title: str
    category: str
    severity: str
    impact: str = ""
    likelihood: str = ""
    mitigation: str


class RiskOutput(BaseModel):
    risks: list[RiskItem] = Field(default_factory=list)
    technical_debt: str = ""
    executive_summary: str = ""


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


# Feature 1: Architecture Review
class ArchitectureHealthScores(BaseModel):
    health: int = Field(ge=0, le=100)
    security: int = Field(ge=0, le=100)
    scalability: int = Field(ge=0, le=100)
    reliability: int = Field(ge=0, le=100)
    cost_efficiency: int = Field(ge=0, le=100)
    maintainability: int = Field(ge=0, le=100)


class ArchitectureReviewOutput(BaseModel):
    scores: ArchitectureHealthScores
    key_risks: list[RiskItem] = Field(default_factory=list)
    recommended_improvements: list[str] = Field(default_factory=list)
    executive_summary: str


# Feature 2: Alternatives Engine
class ArchitectureOption(BaseModel):
    name: str
    description: str
    pros: list[str] = Field(default_factory=list)
    cons: list[str] = Field(default_factory=list)
    risks: list[str] = Field(default_factory=list)
    estimated_cost: str
    complexity: str
    operational_overhead: str


class AlternativesOutput(BaseModel):
    options: list[ArchitectureOption] = Field(default_factory=list)
    recommendation_rationale: str


# Feature 3: Cost Modeling
class CostBreakdown(BaseModel):
    compute: float
    storage: float
    networking: float
    managed_services: float


class CloudCostEstimate(BaseModel):
    provider: str # AWS, Azure, GCP
    monthly_total: float
    annual_total: float
    breakdown: CostBreakdown
    cost_drivers: list[str] = Field(default_factory=list)
    optimization_opportunities: list[str] = Field(default_factory=list)


class CostModelingOutput(BaseModel):
    estimates: list[CloudCostEstimate] = Field(default_factory=list)
    growth_projections: dict = Field(default_factory=dict)


# Feature 4: Threat Modeling
class ThreatItem(BaseModel):
    title: str
    description: str
    likelihood: str
    impact: str
    severity: str
    detection_strategy: str
    mitigation_strategy: str
    ownership: str
    mapping: list[str] = Field(default_factory=list) # STRIDE, OWASP


class ThreatModelOutput(BaseModel):
    threat_inventory: list[ThreatItem] = Field(default_factory=list)


# Feature 5: ADRs
class ADROutput(BaseModel):
    decision: str
    context: str
    alternatives_considered: list[str] = Field(default_factory=list)
    pros: list[str] = Field(default_factory=list)
    cons: list[str] = Field(default_factory=list)
    rejected_alternatives: list[str] = Field(default_factory=list)
    final_recommendation: str
    expected_consequences: list[str] = Field(default_factory=list)


class GuideResponse(BaseModel):
    title: str
    answer: str
    key_points: list[str] = Field(default_factory=list)
    suggested_questions: list[str] = Field(default_factory=list)
    citations: list[str] = Field(default_factory=list)


class DemoScenario(BaseModel):
    id: str
    title: str
    subtitle: str
    description: str
    requirements_text: str
    tags: list[str] = Field(default_factory=list)
    show_first: bool = False
