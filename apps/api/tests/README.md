# Metis Testing Gates

This directory contains the automated test suite for Metis, organized into **7 Gates**.

## Prerequisites

1.  Python 3.12+
2.  Install dependencies:
    ```bash
    pip install -r apps/api/requirements.txt
    ```

## Running the Gates

### Gate 1-7 (Backend & Integration)

We use `pytest` for the majority of the technical gates.

```bash
# Run all gates
python -m pytest apps/api/tests

# Run specific gate
python -m pytest apps/api/tests/test_gate1_foundation.py
```

### Gate 4 (Agent Quality & Benchmarking)

Gate 4 requires running the benchmark corpus through LLMs and scoring the outputs.

```bash
# Run benchmarks (uses active LLM provider)
python apps/api/scripts/benchmark_runner.py
```

Results will be saved to `benchmark_results.json` with detailed scores and reasoning for each stage.

## Gate Descriptions

| Gate | Purpose | Test File |
| :--- | :--- | :--- |
| **1. Foundation** | Verify DB infrastructure | `test_gate1_foundation.py` |
| **2. Workflow** | Verify orchestration & recovery | `test_gate2_workflow.py` |
| **3. Providers** | Verify AI provider modes | `test_gate3_providers.py` |
| **4. Quality** | Verify output utility (Benchmark) | `scripts/benchmark_runner.py` |
| **5. Traceability**| Verify requirement-to-task lineage| `test_gate5_traceability.py` |
| **6. Artifacts** | Verify file generation & bundling | `test_gate6_artifacts.py` |
| **7. E2E User** | Verify full user journey | `test_gate7_e2e.py` |

## Release Readiness

Before a production release:
1. All 7 gates must pass locally.
2. `docker compose up -d` must work from a clean checkout.
3. At least 3 benchmark scenarios must score `>40/50`.
