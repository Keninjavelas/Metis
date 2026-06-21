# Golden Outputs for CI Regression Testing

## Purpose

This document describes the internal golden outputs dataset used for CI regression testing. These outputs are **not** shipped as demos but are used to ensure the LLM and constraint engine produce consistent, high-quality results over time.

## Location

Golden outputs are stored in `docs/golden_outputs/` and are **not** exposed to users. They are used only in CI pipelines.

## Regression Testing Strategy

### Test Scenarios

1. **analytics_01**: Data platform with 10M events/minute
2. **fintech_01**: PCI-DSS payments platform
3. **fintech_02**: Cross-border remittance system
4. **healthcare_01**: HIPAA patient portal
5. **saas_01**: Multi-tenant CRM platform

### Divergence Measurement

When prompts, models, or the constraint engine change:

1. Run the pipeline on each golden scenario
2. Compare outputs to stored golden outputs
3. Measure divergence using:
   - **Pattern Selection**: Jaccard similarity of selected patterns
   - **Architecture**: Structural similarity of service graph
   - **Terraform**: Diff of generated HCL
   - **ADRs**: Semantic similarity of decisions

### Failure Criteria

- **Pattern Selection Divergence > 10%**: Fail build
- **Architecture Structure Divergence > 15%**: Fail build
- **Terraform Syntax Changes**: Fail build (unless intentional)
- **ADR Semantic Divergence > 20%**: Fail build

### Handling Intentional Changes

When changes are intentional (e.g., improving the constraint engine):

1. Update the golden outputs
2. Document the reason for the change
3. Get approval from a maintainer
4. Commit the new golden outputs

## Golden Output Format

Each golden output includes:

```json
{
  "scenario_id": "fintech_01",
  "requirements": "...",
  "expected_patterns": [
    {
      "name": "PCI-DSS Segmentation",
      "score": 0.95
    }
  ],
  "expected_architecture": {
    "services": [...],
    "datastores": [...],
    "deployment_model": "container"
  },
  "expected_terraform_hash": "sha256:...",
  "expected_adrs": [...]
}
```

## CI Integration

The regression test runs in CI:

```bash
# Run regression tests
pytest apps/api/tests/test_regression.py -v

# Update golden outputs (only with approval)
python scripts/update_golden_outputs.py --scenario fintech_01 --approve
```

## Maintenance

### Monthly Review

- Review divergence trends
- Identify patterns that consistently drift
- Update golden outputs if necessary
- Document any intentional changes

### Quarterly Benchmark

- Run full regression suite on all scenarios
- Compare against previous quarter
- Identify quality trends (improving vs degrading)
- Update benchmark scorecard

## Security

Golden outputs may contain sensitive architecture patterns. They are:

1. **Not** committed to public repositories
2. **Not** exposed in demo mode
3. **Not** used for training external models
4. **Only** used for internal CI regression testing

## Future Enhancements

1. **Automated Divergence Detection**: Use semantic similarity to detect drift
2. **Golden Output Generation**: Use high-rated user feedback to generate new golden outputs
3. **A/B Testing**: Compare new model outputs against golden outputs before rollout
4. **Continuous Learning**: Feed successful patterns back into the constraint engine

## Related Documentation

- [Constraint Engine](constraint_engine.md)
- [FinTech Benchmark Scorecard](fintech_benchmark_scorecard.md)
- [Testing Strategy](../apps/api/tests/README.md)
