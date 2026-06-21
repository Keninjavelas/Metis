# Constraint-Satisfaction Pattern Engine

## Overview

Metis uses a constraint-satisfaction pattern engine instead of simple keyword matching or decision trees. This engine evaluates architecture patterns against weighted constraints derived from requirements, compliance frameworks, and non-functional requirements.

## How It Works

### 1. Constraint Extraction

The engine extracts active constraints from requirements:

```python
def _extract_constraints(requirements: RequirementsExtraction) -> list[str]:
    constraints = []
    
    # Compliance constraints
    if "PCI-DSS" in requirements.constraints:
        constraints.append("pci_compliance")
    if "HIPAA" in requirements.constraints:
        constraints.append("hipaa_compliance")
    
    # Scalability constraints
    if "99.95%" in requirements.non_functional_requirements:
        constraints.append("high_availability")
    
    # Data constraints
    if "10 million events" in requirements.functional_requirements:
        constraints.append("high_throughput")
    
    return constraints
```

### 2. Pattern Scoring

Each pattern is scored against active constraints:

```
Pattern Score = Σ(Constraint Weight × Satisfaction Score)
```

- **Constraint Weight**: Adjustable (0.5-1.0), tuned via user feedback
- **Satisfaction Score**: 0.0-1.0 based on pattern-constraint fit

### 3. Pattern Selection

Patterns are ranked by score, and top-scoring patterns are selected with reasoning.

## Constraint Definitions

### PCI-DSS Compliance (weight: 0.95)
- **Required Patterns**: PCI-DSS Segmentation, Event-Driven Ledger, Tokenization Gateway
- **Anti-Patterns**: Public Cloud Storage, Shared Database
- **Description**: Strict network isolation, encryption at rest/transit, audit logging

### HIPAA Compliance (weight: 0.95)
- **Required Patterns**: PHI Vault, Audit Logger, SAML SSO
- **Anti-Patterns**: Public Endpoints, Unencrypted Storage
- **Description**: Protected health information enclaves, access controls, audit trails

### Multi-Tenancy (weight: 0.90)
- **Required Patterns**: Tenant Router, Tenant Policy Engine, Row-Level Security
- **Anti-Patterns**: Shared Database without isolation, Global state
- **Description**: Strict data isolation per tenant, resource quotas

### High Availability (weight: 0.90)
- **Required Patterns**: Multi-AZ Deployment, Auto-scaling, Load Balancing
- **Anti-Patterns**: Single AZ, Single Point of Failure
- **Description**: 99.95%+ uptime, fault tolerance, disaster recovery

### High Throughput (weight: 0.85)
- **Required Patterns**: Event Streaming, Caching Layer, Async Processing
- **Anti-Patterns**: Synchronous processing, Single-threaded design
- **Description**: 10M+ events/minute, low latency, horizontal scaling

## Feedback Loop

The engine learns from user feedback to improve pattern selection:

### Recording Feedback

```bash
POST /patterns/feedback
{
  "pattern_name": "PCI-DSS Segmentation",
  "rating": 5,
  "requirements_text": "Build a PCI-compliant payments platform...",
  "context": {}
}
```

### Weight Adjustment

- **Rating 5**: Increase constraint weights by 10%
- **Rating 4**: Increase constraint weights by 5%
- **Rating 3**: No change
- **Rating 2**: Decrease constraint weights by 5%
- **Rating 1**: Decrease constraint weights by 10%

Weights are bounded to [0.5, 1.0] to prevent extreme values.

### Viewing Current Weights

```bash
GET /patterns/constraint-weights
```

Returns current constraint weights for transparency and debugging.

## API Integration

The pattern engine is integrated into the LLM service:

```python
from app.services.pattern_engine import engine as pattern_engine

# In DeterministicProvider._pattern_selection
def _pattern_selection(self, brief: str) -> PatternSelectionOutput:
    requirements = self._requirements(brief)
    return pattern_engine.select_patterns(requirements)
```

## Future Enhancements

1. **Machine Learning**: Train on successful architectures to predict optimal patterns
2. **Golden Outputs**: Use historical successful runs as training data
3. **Domain Specialization**: FinTech-specific constraint weights vs Healthcare-specific
4. **Real-world Validation**: Benchmark against actual production architectures
