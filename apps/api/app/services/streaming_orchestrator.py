from __future__ import annotations

from typing import Any


def summarize_stage(stage_name: str, result: Any) -> str:
    payload = result.model_dump() if hasattr(result, "model_dump") else result

    if stage_name == "requirements":
        count = len(payload.get("functional_requirements", []))
        return f"Captured {count} core requirements and aligned the system brief."
    if stage_name == "pattern_selection":
        patterns = payload.get("patterns", [])
        primary = patterns[0]["name"] if patterns else "a reference pattern"
        return f"Selected {primary} as the fastest fit for the project constraints."
    if stage_name == "architecture":
        services = len(payload.get("services", []))
        return f"Mapped a {services}-service architecture optimized for secure delivery."
    if stage_name == "review":
        score = payload.get("scores", {}).get("health")
        return f"Validated the design with a {score or 0}/100 health score."
    if stage_name == "cost_modeling":
        estimates = payload.get("estimates", [])
        monthly = estimates[0].get("monthly_total") if estimates else None
        if monthly is not None:
            return f"Projected a baseline monthly cloud cost of ${monthly:.0f}."
        return "Estimated the initial cloud spend envelope."
    if stage_name == "threat_modeling":
        threats = len(payload.get("threat_inventory", []))
        return f"Flagged {threats} high-value security scenarios and mitigations."
    if stage_name == "adrs":
        return "Documented the primary architecture decision and trade-offs."
    if stage_name == "risks":
        risks = len(payload.get("risks", []))
        return f"Ranked {risks} implementation risks for the delivery team."
    if stage_name == "compliance":
        frameworks = len(payload.get("frameworks", []))
        return f"Mapped the architecture against {frameworks} compliance framework(s)."
    if stage_name == "delivery":
        epics = len(payload.get("epics", []))
        return f"Converted the architecture into {epics} delivery epic(s) for execution."
    return f"Completed the {stage_name} stage."
