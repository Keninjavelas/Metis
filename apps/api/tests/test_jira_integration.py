"""
Gate 10: Jira Integration Test

Tests that the Jira integration can create tickets and epics.
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from app.services.jira_integration import create_jira_client
from app.schemas.domain import ADROutput


@pytest.mark.asyncio
async def test_jira_client_creation():
    """Test that Jira client can be created."""
    client = create_jira_client(
        base_url="https://test.atlassian.net",
        email="test@example.com",
        api_token="test_token",
    )
    
    assert client is not None
    assert client.base_url == "https://test.atlassian.net"
    assert client.email == "test@example.com"


@pytest.mark.asyncio
async def test_jira_ticket_creation():
    """Test that Jira ticket can be created from ADR."""
    adr = ADROutput(
        decision="Use PCI-DSS Segmentation",
        context="Payment processing requires strict isolation",
        alternatives_considered=["Shared Database", "Public Cloud"],
        pros=["Compliance", "Security"],
        cons=["Complexity", "Cost"],
        rejected_alternatives=["Shared Database"],
        final_recommendation="Use PCI-DSS Segmentation",
        expected_consequences=["Increased security", "Higher operational overhead"],
    )
    
    client = create_jira_client(
        base_url="https://test.atlassian.net",
        email="test@example.com",
        api_token="test_token",
    )
    
    # Mock the HTTP client
    with patch.object(client, '_build_adr_description') as mock_desc:
        mock_desc.return_value = "Test description"
        
        with patch('httpx.AsyncClient') as mock_client_class:
            mock_client = AsyncMock()
            mock_resp = MagicMock()
            mock_resp.json.return_value = {
                "key": "TEST-123",
                "id": "12345",
                "self": "https://test.atlassian.net/browse/TEST-123",
            }
            mock_resp.status_code = 201
            mock_resp.raise_for_status = MagicMock()
            mock_client.post = AsyncMock(return_value=mock_resp)
            mock_client_class.return_value.__aenter__.return_value = mock_client
            
            result = await client.create_adr_ticket(
                project_key="TEST",
                adr=adr,
                project_name="Test Project",
                context={},
            )
            
            assert result["key"] == "TEST-123"
            assert result["id"] == "12345"


@pytest.mark.asyncio
async def test_jira_priority_mapping():
    """Test that ADR characteristics map to appropriate Jira priorities."""
    client = create_jira_client(
        base_url="https://test.atlassian.net",
        email="test@example.com",
        api_token="test_token",
    )
    
    # Security/critical decisions should get highest priority
    adr_security = ADROutput(
        decision="Implement PCI-DSS encryption",
        context="Security requirement",
        alternatives_considered=[],
        pros=[],
        cons=[],
        rejected_alternatives=[],
        final_recommendation="Implement encryption",
        expected_consequences=[],
    )
    
    priority = client._map_priority(adr_security)
    assert priority == "Highest" or priority == "High", \
        "Security decisions should get high priority"
    
    # Regular decisions should get medium priority
    adr_regular = ADROutput(
        decision="Use microservices",
        context="Architecture decision",
        alternatives_considered=[],
        pros=[],
        cons=[],
        rejected_alternatives=[],
        final_recommendation="Use microservices",
        expected_consequences=[],
    )
    
    priority = client._map_priority(adr_regular)
    assert priority == "Medium", "Regular decisions should get medium priority"


def test_jira_label_generation():
    """Test that appropriate labels are generated for Jira tickets."""
    client = create_jira_client(
        base_url="https://test.atlassian.net",
        email="test@example.com",
        api_token="test_token",
    )
    
    adr_fintech = ADROutput(
        decision="PCI-DSS implementation",
        context="Payment processing",
        alternatives_considered=[],
        pros=[],
        cons=[],
        rejected_alternatives=[],
        final_recommendation="Implement PCI-DSS",
        expected_consequences=[],
    )
    
    labels = client._build_labels(adr_fintech, {"patterns": [{"name": "PCI-DSS Segmentation"}]})
    
    assert "architecture" in labels
    assert "adr" in labels
    assert "metis" in labels
    assert "fintech" in labels or "pattern:pci-dss-segmentation" in labels


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
