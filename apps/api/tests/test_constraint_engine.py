"""
Gate 8: Constraint Engine Accuracy Test

Tests that the constraint-satisfaction pattern engine selects appropriate
patterns based on requirements and constraints.
"""

import pytest
from app.services.pattern_engine import engine as pattern_engine
from app.schemas.domain import RequirementsExtraction


def test_pci_compliance_pattern_selection():
    """Test that PCI-DSS requirements select appropriate patterns."""
    requirements = RequirementsExtraction(
        functional_requirements=["Process payments", "Handle cardholder data"],
        non_functional_requirements=["99.95% uptime", "PCI-DSS compliant"],
        constraints=["PCI-DSS", "encryption at rest", "audit logging"],
        assumptions=["5 million users"],
        stakeholders=["CTO", "Security Officer"],
    )
    
    result = pattern_engine.select_patterns(requirements)
    
    # Should select PCI-specific patterns
    pattern_names = [p.name for p in result.patterns]
    assert any("PCI" in name for name in pattern_names), "Should select PCI-DSS patterns"
    assert any("Segmentation" in name for name in pattern_names), "Should include segmentation"
    
    # Reasoning should mention PCI
    assert "PCI" in result.reasoning.lower() or "compliance" in result.reasoning.lower()


def test_high_availability_pattern_selection():
    """Test that high availability requirements select appropriate patterns."""
    requirements = RequirementsExtraction(
        functional_requirements=["Serve 100k concurrent users"],
        non_functional_requirements=["99.99% uptime", "fault tolerance"],
        constraints=["multi-AZ deployment", "disaster recovery"],
        assumptions=["global user base"],
        stakeholders=["CTO", "DevOps Lead"],
    )
    
    result = pattern_engine.select_patterns(requirements)
    
    # Should select HA patterns
    pattern_names = [p.name for p in result.patterns]
    assert any("multi" in name.lower() or "az" in name.lower() for name in pattern_names), \
        "Should select multi-AZ patterns"
    
    # Reasoning should mention availability
    assert "availability" in result.reasoning.lower() or "uptime" in result.reasoning.lower()


def test_feedback_loop_adjusts_weights():
    """Test that feedback adjusts constraint weights."""
    initial_weights = pattern_engine.get_constraint_weights()
    
    # Record positive feedback for PCI compliance
    requirements = RequirementsExtraction(
        functional_requirements=["Process payments"],
        non_functional_requirements=["PCI-DSS compliant"],
        constraints=["PCI-DSS"],
        assumptions=[],
        stakeholders=[],
    )
    
    pattern_engine.record_feedback(
        requirements=requirements,
        selected_pattern="PCI-DSS Segmentation",
        rating=5,  # High rating should increase weight
    )
    
    new_weights = pattern_engine.get_constraint_weights()
    
    # PCI compliance weight should have increased
    if "pci_compliance" in new_weights:
        assert new_weights["pci_compliance"] >= initial_weights.get("pci_compliance", 0.95), \
            "Positive feedback should increase constraint weight"


def test_constraint_weights_bounded():
    """Test that constraint weights stay within reasonable bounds."""
    # Try to push weight beyond bounds with extreme feedback
    requirements = RequirementsExtraction(
        functional_requirements=["Test"],
        non_functional_requirements=["Test"],
        constraints=["PCI-DSS"],
        assumptions=[],
        stakeholders=[],
    )
    
    for _ in range(20):  # Multiple high ratings
        pattern_engine.record_feedback(
            requirements=requirements,
            selected_pattern="PCI-DSS Segmentation",
            rating=5,
        )
    
    weights = pattern_engine.get_constraint_weights()
    
    # All weights should be within [0.5, 1.0]
    for weight in weights.values():
        assert 0.5 <= weight <= 1.0, f"Weight {weight} is outside bounds [0.5, 1.0]"


def test_multi_tenancy_pattern_selection():
    """Test that multi-tenancy requirements select appropriate patterns."""
    requirements = RequirementsExtraction(
        functional_requirements=["Serve multiple customers"],
        non_functional_requirements=["Data isolation", "Resource quotas"],
        constraints=["multi-tenancy", "row-level security"],
        assumptions=["SaaS platform"],
        stakeholders=["CTO", "Product Manager"],
    )
    
    result = pattern_engine.select_patterns(requirements)
    
    # Should select multi-tenancy patterns
    pattern_names = [p.name for p in result.patterns]
    assert any("tenant" in name.lower() or "multi" in name.lower() for name in pattern_names), \
        "Should select multi-tenancy patterns"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
