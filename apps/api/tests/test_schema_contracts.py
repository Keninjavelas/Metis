import json
from pathlib import Path

from app.schemas.domain import (
    ArchitectureOutput,
    ComplianceOutput,
    DeliveryPlanOutput,
    RequirementsExtraction,
    RiskOutput,
)
from app.services.llm import DeterministicProvider

SCHEMAS_DIR = Path(__file__).resolve().parents[3] / "packages" / "schemas"

SCHEMA_MODEL_PAIRS = [
    ("requirements-extraction.schema.json", RequirementsExtraction, "requirements"),
    ("architecture.schema.json", ArchitectureOutput, "architecture"),
    ("risk.schema.json", RiskOutput, "risks"),
    ("compliance.schema.json", ComplianceOutput, "compliance"),
    ("delivery.schema.json", DeliveryPlanOutput, "delivery"),
]


def _assert_conforms(data: dict, schema: dict) -> None:
    for req_key in schema.get("required", []):
        assert req_key in data, f"Missing required key '{req_key}' in {schema.get('title')}"
    props = schema.get("properties", {})
    for key, prop_spec in props.items():
        if key not in data:
            continue
        val = data[key]
        expected_type = prop_spec.get("type")
        if expected_type == "array":
            assert isinstance(val, list)
            item_spec = prop_spec.get("items", {})
            if item_spec.get("type") == "object":
                for item in val:
                    assert isinstance(item, dict)
                    for item_req in item_spec.get("required", []):
                        assert item_req in item
        elif expected_type == "string":
            assert isinstance(val, str)


def test_package_schemas_match_pydantic_models_and_provider_outputs():
    assert SCHEMAS_DIR.is_dir(), f"Missing schemas directory: {SCHEMAS_DIR}"
    provider = DeterministicProvider()
    brief = "Build an AWS multi-tenant FinTech API with PCI-DSS and SOC2 compliance"
    req_out = provider._requirements(brief)
    pat_out = provider._pattern_selection(brief)
    arch_out = provider._architecture(brief, {"patterns": pat_out.model_dump()})
    risk_out = provider._risks(brief, {"patterns": pat_out.model_dump()})
    comp_out = provider._compliance(brief, {"architecture": arch_out.model_dump(), "patterns": pat_out.model_dump()})
    deliv_out = provider._delivery(brief, {"architecture": arch_out.model_dump(), "patterns": pat_out.model_dump()})

    outputs = {
        "requirements": req_out,
        "architecture": arch_out,
        "risks": risk_out,
        "compliance": comp_out,
        "delivery": deliv_out,
    }

    for filename, model_cls, task_key in SCHEMA_MODEL_PAIRS:
        schema_path = SCHEMAS_DIR / filename
        assert schema_path.is_file(), f"Missing schema contract: {schema_path}"
        schema = json.loads(schema_path.read_text(encoding="utf-8"))
        assert schema["title"] == model_cls.__name__
        model_fields = set(model_cls.model_fields.keys())
        for req_key in schema.get("required", []):
            assert req_key in model_fields, f"{model_cls.__name__} missing schema required field '{req_key}'"
        _assert_conforms(outputs[task_key].model_dump(), schema)
