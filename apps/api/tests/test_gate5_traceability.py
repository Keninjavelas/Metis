import pytest
from app.services.llm import DeterministicProvider
from app.schemas.domain import RequirementsExtraction, ArchitectureOutput, RiskOutput, DeliveryPlanOutput

@pytest.mark.asyncio
async def test_5_1_requirement_trace():
    """Test 5.1: Every service maps to requirement via [Trace: REQ-X]"""
    provider = DeterministicProvider()
    
    # We need a brief that triggers some services
    brief = "payment platform"
    reqs, _ = await provider.generate_structured(
        task_name="requirements",
        brief=brief,
        response_model=RequirementsExtraction
    )
    
    arch, _ = await provider.generate_structured(
        task_name="architecture",
        brief=brief,
        response_model=ArchitectureOutput,
        context={"requirements": reqs.model_dump()}
    )
    
    for service in arch.services:
        assert "[Trace: REQ-" in service.responsibility or "[Trace: NFR-" in service.responsibility

@pytest.mark.asyncio
async def test_5_2_risk_trace():
    """Test 5.2: Every risk references service or requirement"""
    provider = DeterministicProvider()
    brief = "payment platform"
    
    risks, _ = await provider.generate_structured(
        task_name="risks",
        brief=brief,
        response_model=RiskOutput
    )
    
    for risk in risks.risks:
        assert "[Trace: " in risk.mitigation

@pytest.mark.asyncio
async def test_5_3_delivery_trace():
    """Test 5.3: No orphan tasks - tasks reference requirements or risks"""
    provider = DeterministicProvider()
    
    delivery, _ = await provider.generate_structured(
        task_name="delivery",
        brief="payment",
        response_model=DeliveryPlanOutput,
        context={"architecture": {}} # Minimal context for test
    )
    
    for task in delivery.tasks:
        assert "[Trace: " in task
