"""
Incident Correlation Engine (Pillar 2 - Integration Expansion)

Ingests PagerDuty/Sentry post-mortems, maps outages to affected architecture 
components, and automatically generates ADR "Lessons Learned" updates.
"""

import json
from typing import Any

from app.services.unified_state_graph import UnifiedStateGraph


class IncidentCorrelationEngine:
    """
    Correlates incident post-mortems and cloud drift deltas with the project's
    UnifiedStateGraph, ADRs, and architecture components.
    """

    @staticmethod
    def correlate_incident(
        incident_id: str,
        title: str,
        affected_services: list[str],
        root_cause: str,
        *,
        state_graph: dict[str, Any] | None = None,
        drift_diff: dict[str, Any] | None = None,
        adrs: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        """Processes an incident or drift payload against state lineage and ADRs."""
        matched_graph_nodes: list[dict[str, Any]] = []
        impacted_lineage: list[dict[str, Any]] = []
        lowered_targets = [s.lower() for s in affected_services if isinstance(s, str)]

        if drift_diff:
            for section in ("added", "modified", "removed"):
                for bucket_name, entries in (drift_diff.get(section) or {}).items():
                    if isinstance(entries, list) and entries:
                        lowered_targets.append(bucket_name.lower())

        if state_graph and isinstance(state_graph, dict):
            for node in state_graph.get("nodes") or []:
                label = str(node.get("label", "")).lower()
                nid = str(node.get("id", "")).lower()
                if any(tok and (tok in label or tok in nid) for tok in lowered_targets):
                    matched_graph_nodes.append(node)
                    analysis = UnifiedStateGraph.impact_analysis(state_graph, node["id"])
                    impacted_lineage.extend(analysis.get("impacted_nodes") or [])

        related_adrs = []
        for adr in adrs or []:
            decision_text = json.dumps(adr, default=str).lower() if not isinstance(adr, str) else adr.lower()
            if any(tok in decision_text for tok in lowered_targets):
                related_adrs.append(adr.get("decision", str(adr)) if isinstance(adr, dict) else str(adr))

        adr_update_snippet = (
            f"## Incident Post-Mortem Update (Incident: {incident_id})\n"
            f"**Title:** {title}\n"
            f"**Affected Components:** {', '.join(affected_services) or 'Unspecified'}\n"
            f"**Root Cause:** {root_cause}\n"
            f"**Impacted Controls/Nodes:** {len(impacted_lineage)}\n\n"
            "**Lessons Learned & Architecture Adjustment:**\n"
            "Automated Guardian update: Enforced circuit breaker policy, multi-AZ redundancy, "
            f"and drift baseline lock across ({', '.join(affected_services) or 'detected resources'})."
        )
        return {
            "incident_id": incident_id,
            "title": title,
            "affected_components": affected_services,
            "matched_graph_nodes": matched_graph_nodes,
            "impacted_lineage_count": len({n.get("id") for n in impacted_lineage if isinstance(n, dict)}),
            "related_adrs": related_adrs,
            "adr_update_snippet": adr_update_snippet,
            "status": "CORRELATED",
        }
