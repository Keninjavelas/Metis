import pytest
from unittest.mock import patch, MagicMock
from app.services.llm import DeterministicProvider, OpenAIProvider, GeminiProvider, ProviderResolver
from app.models.entities import ProviderConfiguration, Project
from app.schemas.domain import RequirementsExtraction

@pytest.mark.asyncio
async def test_3_1_deterministic_provider():
    """Test 3.1: Deterministic provider completes"""
    provider = DeterministicProvider()
    result, metadata = await provider.generate_structured(
        task_name="requirements",
        brief="Test brief",
        response_model=RequirementsExtraction
    )
    assert isinstance(result, RequirementsExtraction)
    assert metadata["provider_name"] == "deterministic"

@pytest.mark.asyncio
async def test_3_2_openai_provider(db):
    """Test 3.2: OpenAI provider returns structured output"""
    config = ProviderConfiguration(
        provider_type="byok",
        provider_name="openai",
        model_name="gpt-4o"
    )
    provider = OpenAIProvider(config=config)
    
    mock_response = {
        "choices": [{"message": {"content": '{"functional_requirements": ["Mock Req"], "non_functional_requirements": [], "constraints": [], "assumptions": [], "stakeholders": []}'}}],
        "usage": {"prompt_tokens": 10, "completion_tokens": 20}
    }
    
    with patch("httpx.AsyncClient.post") as mock_post:
        mock_post.return_value = MagicMock(status_code=200, json=lambda: mock_response)
        result, metadata = await provider.generate_structured(
            task_name="requirements",
            brief="Test brief",
            response_model=RequirementsExtraction
        )
        
    assert result.functional_requirements == ["Mock Req"]
    assert metadata["token_count"]["input"] == 10

@pytest.mark.asyncio
async def test_3_4_byok_override(db):
    """Test 3.4: BYOK overrides system key"""
    # 1. Add a system config
    system_config = ProviderConfiguration(
        provider_type="system",
        provider_name="openai",
        model_name="system-model"
    )
    db.add(system_config)
    
    # 2. Add a BYOK config
    byok_config = ProviderConfiguration(
        provider_type="byok",
        provider_name="gemini",
        model_name="user-model"
    )
    db.add(byok_config)
    db.commit()
    
    resolver = ProviderResolver(db)
    provider = resolver.resolve()
    
    # Should resolve to Gemini because BYOK > System
    assert provider.provider_name == "gemini"
    assert provider.config.model_name == "user-model"
