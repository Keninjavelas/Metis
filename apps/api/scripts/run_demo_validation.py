"""Validation runner that runs the deterministic provider for all 3 demo
scenarios and writes the captured artifacts to per-scenario JSON files plus
a comparison summary.

Usage:
    cd apps/api
    python scripts/run_demo_validation.py
"""
from __future__ import annotations

import asyncio
import json
import os
import sys
from pathlib import Path
from typing import Any

# Ensure the apps/api directory is on the path so `app` can be imported.
HERE = Path(__file__).resolve().parent
API_ROOT = HERE.parent
sys.path.insert(0, str(API_ROOT))

from app.services.demo_scenarios import DEMO_SCENARIOS  # noqa: E402
from app.services.llm import DeterministicProvider  # noqa: E402
from app.schemas.domain import (  # noqa: E402
    ADROutput,
    AlternativesOutput,
    ArchitectureOutput,
    ArchitectureReviewOutput,
    ComplianceOutput,
    CostModelingOutput,
    DeliveryPlanOutput,
    RequirementsExtraction,
    RiskOutput,
    ThreatModelOutput,
)

STAGES = [
    ("requirements", RequirementsExtraction),
    ("architecture", ArchitectureOutput),
    ("review", ArchitectureReviewOutput),
    ("alternatives", AlternativesOutput),
    ("threat_modeling", ThreatModelOutput),
    ("cost_modeling", CostModelingOutput),
    ("adrs", ADROutput),
    ("risks", RiskOutput),
    ("compliance", ComplianceOutput),
    ("delivery", DeliveryPlanOutput),
]

OUTPUT_DIR = API_ROOT / "data" / "demo_validation"


def _run_sync(provider: DeterministicProvider, task_name: str, model, brief: str, context: dict[str, Any] | None = None) -> Any:
    """Run a single deterministic stage synchronously.

    The deterministic provider's stage functions take either `(brief)` or
    `(brief, context)` depending on the stage. We dispatch accordingly.
    """
    two_arg_stages = {
        "architecture", "review", "alternatives", "threat_modeling",
        "cost_modeling", "adrs", "compliance", "delivery",
    }
    fn_name = {
        "requirements": "_requirements",
        "architecture": "_architecture",
        "review": "_review",
        "alternatives": "_alternatives",
        "threat_modeling": "_threat_modeling",
        "cost_modeling": "_cost_modeling",
        "adrs": "_adrs",
        "risks": "_risks",
        "compliance": "_compliance",
        "delivery": "_delivery",
    }[task_name]
    fn = getattr(provider, fn_name)
    if task_name in two_arg_stages:
        raw = fn(brief, context or {})
    else:
        raw = fn(brief)
    return model.model_validate(raw)


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    provider = DeterministicProvider()

    comparison_rows: list[dict[str, Any]] = []

    for scenario in DEMO_SCENARIOS:
        print(f"\n=== Running deterministic workflow for: {scenario.title} ===")
        captured: dict[str, Any] = {
            "scenario": {
                "id": scenario.id,
                "title": scenario.title,
                "subtitle": scenario.subtitle,
                "description": scenario.description,
                "tags": scenario.tags,
            },
            "stages": {},
        }
        brief = scenario.requirements_text
        context: dict[str, Any] = {}

        for stage_name, model in STAGES:
            value = _run_sync(provider, stage_name, model, brief, context)
            serialized = value.model_dump() if hasattr(value, "model_dump") else value
            captured["stages"][stage_name] = serialized
            # Wire downstream context for dependent stages
            context[stage_name] = serialized

        # Build executive summary from the architecture review
        review = captured["stages"].get("review", {})
        captured["executive_summary"] = review.get("executive_summary", "")

        # Write per-scenario artifact file
        out_path = OUTPUT_DIR / f"{scenario.id}.json"
        out_path.write_text(json.dumps(captured, indent=2), encoding="utf-8")
        print(f"  -> wrote {out_path.relative_to(API_ROOT)}")

        architecture = captured["stages"].get("architecture", {})
        review = captured["stages"].get("review", {})
        threats = captured["stages"].get("threat_modeling", {})
        cost = captured["stages"].get("cost_modeling", {})
        adr = captured["stages"].get("adrs", {})
        compliance = captured["stages"].get("compliance", {})

        primary_service_names = [s.get("name", "") for s in architecture.get("services", [])][:3]
        cost_estimate = (cost.get("estimates") or [{}])[0]
        compliance_names = [f.get("name", "") for f in compliance.get("frameworks", [])]

        comparison_rows.append(
            {
                "scenario_id": scenario.id,
                "title": scenario.title,
                "architecture_style": architecture.get("deployment_model", ""),
                "primary_services": primary_service_names,
                "primary_risks": [r.get("title", "") for r in review.get("key_risks", [])][:2],
                "compliance_frameworks": compliance_names,
                "monthly_cost_usd": cost_estimate.get("monthly_total"),
                "annual_cost_usd": cost_estimate.get("annual_total"),
                "recommended_architecture": (
                    captured["stages"].get("alternatives", {}).get("recommendation_rationale", "")
                )[:120],
                "threat_count": len(threats.get("threat_inventory", [])),
                "service_count": len(architecture.get("services", [])),
                "adr_present": bool(adr.get("decision")),
                "adr_decision": adr.get("decision", ""),
                "executive_summary": review.get("executive_summary", ""),
            }
        )

    # Write comparison summary
    comparison_path = OUTPUT_DIR / "comparison.json"
    comparison_path.write_text(json.dumps(comparison_rows, indent=2), encoding="utf-8")
    print(f"\nComparison summary written to {comparison_path.relative_to(API_ROOT)}")

    # Write a human-readable markdown table
    md_lines = [
        "# Demo Scenario Output Comparison",
        "",
        f"Generated deterministic artifacts for {len(comparison_rows)} demo scenarios.",
        "",
        "| Scenario | Architecture Style | Primary Services | Primary Risks | Compliance | Monthly Cost | Threats | Services | ADR Present |",
        "| :--- | :--- | :--- | :--- | :--- | ---: | ---: | ---: | :---: |",
    ]
    for row in comparison_rows:
        md_lines.append(
            "| {title} | {style} | {services} | {risks} | {compliance} | ${cost:,.0f} | {threats} | {service_count} | {adr} |".format(
                title=row["title"],
                style=row["architecture_style"],
                services=", ".join(row["primary_services"]),
                risks="; ".join(row["primary_risks"]),
                compliance=", ".join(row["compliance_frameworks"]),
                cost=row["monthly_cost_usd"] or 0,
                threats=row["threat_count"],
                service_count=row["service_count"],
                adr="Yes" if row["adr_present"] else "No",
            )
        )
    md_lines.append("")
    md_lines.append("## ADR Decisions")
    for row in comparison_rows:
        md_lines.append(f"- **{row['title']}**: {row['adr_decision']}")

    md_lines.append("")
    md_lines.append("## Executive Summaries")
    for row in comparison_rows:
        md_lines.append(f"- **{row['title']}**: {row['executive_summary']}")

    md_path = OUTPUT_DIR / "comparison.md"
    md_path.write_text("\n".join(md_lines), encoding="utf-8")
    print(f"Markdown comparison written to {md_path.relative_to(API_ROOT)}")


if __name__ == "__main__":
    main()
