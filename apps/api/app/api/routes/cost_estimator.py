"""
Cost Estimator Routes

Provides token and cost estimation for workflow runs before execution.
This transparency builds trust, especially in FinTech where budget is critical.
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.entities import Project, User, WorkflowRun

router = APIRouter(prefix="/cost-estimator", tags=["cost-estimator"])


class CostEstimateRequest(BaseModel):
    """Request for cost estimation before running a workflow."""
    project_id: str = Field(..., description="Project ID to estimate costs for")
    stages: list[str] = Field(
        default_factory=list,
        description="Stages to run (empty = all stages)",
    )


class StageCostEstimate(BaseModel):
    """Cost estimate for a single stage."""
    stage_name: str
    estimated_input_tokens: int
    estimated_output_tokens: int
    estimated_cost_usd: float


class CostEstimateResponse(BaseModel):
    """Response with cost estimation."""
    total_stages: int
    total_estimated_input_tokens: int
    total_estimated_output_tokens: int
    total_estimated_cost_usd: float
    stage_breakdown: list[StageCostEstimate]
    currency: str = "USD"
    llm_provider: str
    max_llm_calls_limit: int


# Token estimates per stage (based on historical averages)
# These are conservative estimates to avoid underestimating costs
STAGE_TOKEN_ESTIMATES = {
    "requirements": {"input": 500, "output": 1000},
    "pattern_selection": {"input": 1500, "output": 800},
    "architecture": {"input": 2000, "output": 3000},
    "review": {"input": 3000, "output": 1500},
    "alternatives": {"input": 2500, "output": 2000},
    "cost_modeling": {"input": 2000, "output": 1500},
    "threat_modeling": {"input": 2500, "output": 2000},
    "adrs": {"input": 3000, "output": 2500},
    "risks": {"input": 2000, "output": 1500},
    "compliance": {"input": 2500, "output": 2000},
    "delivery": {"input": 2000, "output": 1500},
}

ALL_STAGES = list(STAGE_TOKEN_ESTIMATES.keys())


def get_cost_per_1k_tokens() -> float:
    """Get cost per 1K tokens based on configured LLM provider."""
    provider = settings.llm_provider.lower()
    if provider == "openai":
        return settings.openai_cost_per_1k_tokens
    elif provider == "anthropic":
        return settings.anthropic_cost_per_1k_tokens
    elif provider == "gemini":
        return settings.gemini_cost_per_1k_tokens
    else:
        return 0.002  # Default fallback


@router.post("/estimate", response_model=CostEstimateResponse)
def estimate_cost(
    payload: CostEstimateRequest,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Estimate token usage and cost for a workflow run.
    
    This allows users to see the cost impact before clicking "Run",
    building trust through transparency.
    """
    # Verify project exists and belongs to user's organization
    project = db.scalar(
        select(Project).where(
            Project.id == payload.project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    # Determine which stages to estimate
    stages_to_run = payload.stages if payload.stages else ALL_STAGES
    
    # Validate stages
    invalid_stages = [s for s in stages_to_run if s not in STAGE_TOKEN_ESTIMATES]
    if invalid_stages:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid stages: {', '.join(invalid_stages)}",
        )

    # Calculate costs
    cost_per_1k = get_cost_per_1k_tokens()
    total_input_tokens = 0
    total_output_tokens = 0
    stage_breakdown = []

    for stage in stages_to_run:
        estimates = STAGE_TOKEN_ESTIMATES[stage]
        input_tokens = estimates["input"]
        output_tokens = estimates["output"]
        stage_cost = ((input_tokens + output_tokens) / 1000) * cost_per_1k
        
        total_input_tokens += input_tokens
        total_output_tokens += output_tokens
        
        stage_breakdown.append(
            StageCostEstimate(
                stage_name=stage,
                estimated_input_tokens=input_tokens,
                estimated_output_tokens=output_tokens,
                estimated_cost_usd=round(stage_cost, 4),
            )
        )

    total_cost = ((total_input_tokens + total_output_tokens) / 1000) * cost_per_1k

    return CostEstimateResponse(
        total_stages=len(stages_to_run),
        total_estimated_input_tokens=total_input_tokens,
        total_estimated_output_tokens=total_output_tokens,
        total_estimated_cost_usd=round(total_cost, 4),
        stage_breakdown=stage_breakdown,
        llm_provider=settings.llm_provider,
        max_llm_calls_limit=settings.max_llm_calls_per_run,
    )


@router.get("/pricing")
def get_pricing_info():
    """
    Get current pricing information for the configured LLM provider.
    
    Useful for displaying in the UI to help users understand costs.
    """
    return {
        "llm_provider": settings.llm_provider,
        "cost_per_1k_tokens_usd": get_cost_per_1k_tokens(),
        "max_llm_calls_per_run": settings.max_llm_calls_per_run,
        "currency": "USD",
        "note": "Estimates are based on historical averages. Actual costs may vary based on prompt complexity.",
    }
