from __future__ import annotations

import json
import re
from datetime import UTC, datetime
from itertools import combinations
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.domain import DemoScenario

REQUIRED_CAPTURED_SECTIONS = [
    "requirements",
    "architecture",
    "review",
    "alternatives",
    "threats",
    "cost",
    "adr",
    "executive_summary",
]


class QualityDimension(BaseModel):
    score: int = Field(ge=0, le=5)
    status: str
    rationale: str


class ScenarioValidationResult(BaseModel):
    scenario_id: str
    title: str
    status: str
    output_path: str
    missing_sections: list[str] = Field(default_factory=list)
    quality: dict[str, QualityDimension]
    notes: list[str] = Field(default_factory=list)
    metrics: dict[str, Any] = Field(default_factory=dict)


class ScenarioComparison(BaseModel):
    status: str
    average_overlap: float
    overlap_warnings: list[str] = Field(default_factory=list)
    pairwise_overlaps: dict[str, float] = Field(default_factory=dict)


class DemoValidationReport(BaseModel):
    generated_at: datetime
    deterministic_demo_mode: bool
    scenarios: list[ScenarioValidationResult]
    comparison: ScenarioComparison
    milestone_status: str


def build_captured_outputs(
    *,
    scenario: DemoScenario,
    run_id: str,
    outputs: dict[str, dict[str, Any]],
    run_summary: str | None,
) -> dict[str, Any]:
    review = outputs.get("review", {})
    return {
        "scenario": {
            "id": scenario.id,
            "title": scenario.title,
            "subtitle": scenario.subtitle,
            "description": scenario.description,
            "tags": scenario.tags,
            "requirements_text": scenario.requirements_text,
        },
        "run_id": run_id,
        "requirements": outputs.get("requirements", {}),
        "architecture": outputs.get("architecture", {}),
        "review": review,
        "alternatives": outputs.get("alternatives", {}),
        "threats": outputs.get("threat_modeling", {}),
        "cost": outputs.get("cost_modeling", {}),
        "adr": outputs.get("adrs", {}),
        "executive_summary": review.get("executive_summary") or run_summary or "",
    }


def write_captured_outputs(output_dir: Path, scenario_id: str, captured: dict[str, Any]) -> Path:
    output_dir.mkdir(parents=True, exist_ok=True)
    path = output_dir / f"{scenario_id}.json"
    path.write_text(json.dumps(captured, indent=2), encoding="utf-8")
    return path


def evaluate_scenario_capture(scenario: DemoScenario, captured: dict[str, Any], output_path: Path) -> ScenarioValidationResult:
    missing_sections = [section for section in REQUIRED_CAPTURED_SECTIONS if not _has_content(captured.get(section))]
    notes: list[str] = []
    metrics = {
        "service_count": len(captured.get("architecture", {}).get("services", [])),
        "risk_count": len(captured.get("review", {}).get("key_risks", [])),
        "threat_count": len(captured.get("threats", {}).get("threat_inventory", [])),
        "alternative_count": len(captured.get("alternatives", {}).get("options", [])),
        "cost_estimate_count": len(captured.get("cost", {}).get("estimates", [])),
        "adr_present": bool(captured.get("adr")),
        "summary_word_count": len(str(captured.get("executive_summary", "")).split()),
    }

    coherence = _score_coherence(captured, missing_sections, metrics, notes)
    realism = _score_realism(scenario, captured, metrics, notes)
    consultant_grade = _score_consultant_grade(captured, metrics, notes)

    overall_score = coherence.score + realism.score + consultant_grade.score
    status = "pass" if not missing_sections and overall_score >= 11 else "warn" if overall_score >= 8 else "fail"

    return ScenarioValidationResult(
        scenario_id=scenario.id,
        title=scenario.title,
        status=status,
        output_path=str(output_path),
        missing_sections=missing_sections,
        quality={
            "coherence": coherence,
            "realism": realism,
            "consultant_grade": consultant_grade,
        },
        notes=notes,
        metrics=metrics,
    )


def compare_scenario_results(results: list[ScenarioValidationResult], captures: dict[str, dict[str, Any]]) -> ScenarioComparison:
    if len(results) < 2:
        return ScenarioComparison(status="pass", average_overlap=0.0)

    pairwise_overlaps: dict[str, float] = {}
    overlap_warnings: list[str] = []
    overlaps: list[float] = []

    for left, right in combinations(results, 2):
        left_signature = _scenario_signature(captures[left.scenario_id])
        right_signature = _scenario_signature(captures[right.scenario_id])
        overlap = _jaccard(left_signature, right_signature)
        label = f"{left.scenario_id} vs {right.scenario_id}"
        pairwise_overlaps[label] = round(overlap, 3)
        overlaps.append(overlap)
        if overlap >= 0.68:
            overlap_warnings.append(
                f"{label} share too much output structure ({overlap:.0%} overlap). Review differentiation."
            )

    average_overlap = sum(overlaps) / len(overlaps)
    status = "pass" if average_overlap < 0.55 and not overlap_warnings else "warn"
    return ScenarioComparison(
        status=status,
        average_overlap=round(average_overlap, 3),
        overlap_warnings=overlap_warnings,
        pairwise_overlaps=pairwise_overlaps,
    )


def build_report(
    *,
    results: list[ScenarioValidationResult],
    captures: dict[str, dict[str, Any]],
    deterministic_demo_mode: bool,
) -> DemoValidationReport:
    comparison = compare_scenario_results(results, captures)
    milestone_status = "pass"
    if any(result.status == "fail" for result in results):
        milestone_status = "fail"
    elif comparison.status != "pass" or any(result.status == "warn" for result in results):
        milestone_status = "warn"

    return DemoValidationReport(
        generated_at=datetime.now(UTC),
        deterministic_demo_mode=deterministic_demo_mode,
        scenarios=results,
        comparison=comparison,
        milestone_status=milestone_status,
    )


def write_report_files(output_dir: Path, report: DemoValidationReport) -> tuple[Path, Path]:
    output_dir.mkdir(parents=True, exist_ok=True)
    json_path = output_dir / "demo_validation_report.json"
    md_path = output_dir / "demo_validation_report.md"
    json_path.write_text(report.model_dump_json(indent=2), encoding="utf-8")
    md_path.write_text(_render_markdown_report(report), encoding="utf-8")
    return json_path, md_path


def _score_coherence(
    captured: dict[str, Any],
    missing_sections: list[str],
    metrics: dict[str, Any],
    notes: list[str],
) -> QualityDimension:
    score = 5
    rationale: list[str] = []

    if missing_sections:
        score -= min(3, len(missing_sections))
        rationale.append(f"Missing sections: {', '.join(missing_sections)}.")
        notes.append("One or more required demonstration outputs are missing.")

    if metrics["service_count"] == 0:
        score -= 2
        rationale.append("Architecture output does not describe any services.")
    if metrics["summary_word_count"] < 10:
        score -= 1
        rationale.append("Executive summary is too thin to support a polished demo.")
    if metrics["threat_count"] == 0:
        score -= 1
        rationale.append("Threat model is missing or empty.")

    score = max(0, min(5, score))
    if score >= 4:
        status = "pass"
    elif score >= 3:
        status = "warn"
    else:
        status = "fail"

    if not rationale:
        rationale.append("All required sections are present and the outputs align as a single coherent review package.")

    return QualityDimension(score=score, status=status, rationale=" ".join(rationale))


def _score_realism(
    scenario: DemoScenario,
    captured: dict[str, Any],
    metrics: dict[str, Any],
    notes: list[str],
) -> QualityDimension:
    score = 1
    rationale: list[str] = []
    output_text = json.dumps(captured).lower()
    domain_terms = _scenario_terms(scenario)
    term_matches = sum(1 for term in domain_terms if term in output_text)
    numeric_matches = len(re.findall(r"\b\d+(?:\.\d+)?\b", output_text))

    if term_matches >= 3:
        score += 2
        rationale.append(f"Outputs reflect scenario-specific language ({term_matches} domain term matches).")
    elif term_matches >= 1:
        score += 1
        rationale.append("Outputs show some scenario-specific grounding.")
    else:
        notes.append(f"{scenario.title} may feel generic because domain-specific terminology is sparse.")
        rationale.append("Outputs do not strongly reflect scenario-specific terminology.")

    if numeric_matches >= 5:
        score += 1
        rationale.append("Outputs include concrete quantitative signals instead of only generic prose.")

    if metrics["cost_estimate_count"] > 0 and metrics["threat_count"] > 0:
        score += 1
        rationale.append("The package includes both financial and risk realism signals.")

    score = max(0, min(5, score))
    status = "pass" if score >= 4 else "warn" if score >= 3 else "fail"
    return QualityDimension(score=score, status=status, rationale=" ".join(rationale))


def _score_consultant_grade(
    captured: dict[str, Any],
    metrics: dict[str, Any],
    notes: list[str],
) -> QualityDimension:
    score = 0
    rationale: list[str] = []

    if metrics["service_count"] >= 3:
        score += 1
    else:
        notes.append("Architecture may need more concrete service decomposition for a consultant-grade demo.")

    if metrics["alternative_count"] >= 2:
        score += 1
    else:
        notes.append("Alternatives output is too thin for strong trade-off storytelling.")

    if metrics["risk_count"] >= 1 and metrics["threat_count"] >= 1:
        score += 1

    cost_estimates = captured.get("cost", {}).get("estimates", [])
    if cost_estimates and cost_estimates[0].get("optimization_opportunities"):
        score += 1

    adr = captured.get("adr", {})
    if adr.get("final_recommendation") and adr.get("alternatives_considered"):
        score += 1

    if score < 4:
        rationale.append("Some outputs are present but still need more executive polish or decision depth.")
    else:
        rationale.append("The package provides trade-offs, risks, costs, and recommendation rationale suitable for a first demonstration.")

    status = "pass" if score >= 4 else "warn" if score >= 3 else "fail"
    return QualityDimension(score=score, status=status, rationale=" ".join(rationale))


def _has_content(value: Any) -> bool:
    if value is None:
        return False
    if isinstance(value, str):
        return bool(value.strip())
    if isinstance(value, (list, tuple, set, dict)):
        return len(value) > 0
    return True


def _scenario_terms(scenario: DemoScenario) -> set[str]:
    tokens = set()
    for text in [scenario.title, scenario.subtitle, scenario.description, scenario.requirements_text, *scenario.tags]:
        tokens.update(_tokenize(text))
    return {token for token in tokens if len(token) > 3}


def _scenario_signature(captured: dict[str, Any]) -> set[str]:
    architecture = captured.get("architecture", {})
    review = captured.get("review", {})
    adr = captured.get("adr", {})
    services = architecture.get("services", [])
    recommendations = review.get("recommended_improvements", [])
    signature_source = " ".join(
        [
            captured.get("scenario", {}).get("title", ""),
            " ".join(service.get("name", "") for service in services),
            " ".join(recommendations),
            str(adr.get("decision", "")),
            str(captured.get("executive_summary", "")),
        ]
    )
    return _tokenize(signature_source)


def _tokenize(text: str) -> set[str]:
    return {token for token in re.findall(r"[a-z0-9]+", text.lower()) if token}


def _jaccard(left: set[str], right: set[str]) -> float:
    if not left and not right:
        return 0.0
    return len(left & right) / len(left | right)


def _render_markdown_report(report: DemoValidationReport) -> str:
    lines = [
        "# Demo Output Validation Report",
        "",
        f"- Generated: {report.generated_at.isoformat()}",
        f"- Deterministic demo mode: {'yes' if report.deterministic_demo_mode else 'no'}",
        f"- Milestone status: {report.milestone_status.upper()}",
        "",
        "## Scenario Results",
        "",
        "| Scenario | Status | Coherence | Realism | Consultant Grade |",
        "| :--- | :--- | :---: | :---: | :---: |",
    ]

    for scenario in report.scenarios:
        lines.append(
            f"| {scenario.title} | {scenario.status.upper()} | "
            f"{scenario.quality['coherence'].score}/5 | "
            f"{scenario.quality['realism'].score}/5 | "
            f"{scenario.quality['consultant_grade'].score}/5 |"
        )

    lines.extend(
        [
            "",
            "## Cross-Scenario Differentiation",
            "",
            f"- Status: {report.comparison.status.upper()}",
            f"- Average overlap: {report.comparison.average_overlap:.0%}",
        ]
    )

    if report.comparison.overlap_warnings:
        lines.append("- Warnings:")
        for warning in report.comparison.overlap_warnings:
            lines.append(f"  - {warning}")

    lines.append("")
    lines.append("## Detailed Notes")
    lines.append("")
    for scenario in report.scenarios:
        lines.append(f"### {scenario.title}")
        lines.append(f"- Output file: {scenario.output_path}")
        if scenario.missing_sections:
            lines.append(f"- Missing sections: {', '.join(scenario.missing_sections)}")
        for label, dimension in scenario.quality.items():
            lines.append(f"- {label.replace('_', ' ').title()}: {dimension.score}/5. {dimension.rationale}")
        for note in scenario.notes:
            lines.append(f"- Note: {note}")
        lines.append("")

    return "\n".join(lines)


class DemoValidationService:
    """Validates demo scenarios and captured workflow runs against completeness criteria."""

    @staticmethod
    def validate_scenario(scenario: DemoScenario, outputs: dict[str, Any] | None = None) -> dict[str, Any]:
        payload = outputs or {}
        missing = [k for k in ("requirements", "architecture", "risks", "compliance", "delivery") if k not in payload]
        has_artifacts = bool(payload.get("artifacts"))
        return {
            "scenario_id": scenario.id,
            "title": scenario.title,
            "valid": bool(scenario.requirements_text and scenario.tags),
            "missing_stages": missing,
            "has_artifacts": has_artifacts,
            "tags": list(scenario.tags),
        }
