"""
Unified State Graph (USG) (Pillar 2 - Integration Expansion)

Builds a unified provenance DAG linking Requirements (REQ-*) -> Decisions (ADR-*) ->
Architecture Services/Datastores (SVC-*) -> STRIDE Threats (RSK-*) ->
Compliance Controls (CTL-*) -> Terraform HCL resources (TF-*), performs downstream
impact analysis, and maps runtime observability telemetry onto architecture nodes.
"""

from __future__ import annotations

import re
from collections import deque
from typing import Any


class UnifiedStateGraph:
    """Unified lineage DAG, impact analyzer, and telemetry health mapper."""

    @staticmethod
    def build_from_run(
        *,
        requirements: dict[str, Any] | None = None,
        architecture: dict[str, Any] | None = None,
        risks: dict[str, Any] | None = None,
        compliance: dict[str, Any] | None = None,
        adrs: list[dict[str, Any]] | dict[str, Any] | None = None,
        terraform_hcl: str = "",
    ) -> dict[str, Any]:
        nodes: list[dict[str, Any]] = []
        edges: list[dict[str, Any]] = []
        node_ids: set[str] = set()

        def add_node(node_id: str, kind: str, label: str, metadata: dict[str, Any] | None = None) -> None:
            if node_id in node_ids:
                return
            node_ids.add(node_id)
            nodes.append({"id": node_id, "kind": kind, "label": label, "metadata": metadata or {}})

        reqs = requirements or {}
        req_items = list(reqs.get("functional_requirements") or []) + list(reqs.get("non_functional_requirements") or [])
        for idx, item in enumerate(req_items[:12], start=1):
            add_node(f"REQ-{idx}", "requirement", str(item)[:140])

        arch = architecture or {}
        svc_ids: list[str] = []
        for idx, svc in enumerate(arch.get("services") or [], start=1):
            name = svc.get("name", f"Service-{idx}") if isinstance(svc, dict) else str(svc)
            nid = f"SVC-{idx}"
            svc_ids.append(nid)
            add_node(nid, "service", str(name), {"responsibility": svc.get("responsibility", "") if isinstance(svc, dict) else ""})
            if f"REQ-{((idx - 1) % max(len(req_items[:12]), 1)) + 1}" in node_ids:
                edges.append({"source": f"REQ-{((idx - 1) % max(len(req_items[:12]), 1)) + 1}", "target": nid, "relation": "realized_by"})

        for idx, ds in enumerate(arch.get("datastores") or [], start=1):
            name = ds.get("name", f"Datastore-{idx}") if isinstance(ds, dict) else str(ds)
            nid = f"SVC-DB-{idx}"
            svc_ids.append(nid)
            add_node(nid, "datastore", str(name))
            if svc_ids and svc_ids[0] != nid:
                edges.append({"source": svc_ids[0], "target": nid, "relation": "persists_to"})

        # ADRs linked from requirements to architecture nodes
        adr_list: list[dict[str, Any]] = []
        if isinstance(adrs, dict):
            adr_list = [adrs]
        elif isinstance(adrs, list):
            adr_list = adrs
        for idx, adr in enumerate(adr_list, start=1):
            title = adr.get("decision") or adr.get("title") or f"Decision {idx}"
            aid = f"ADR-{idx}"
            add_node(aid, "decision", str(title)[:140])
            if "REQ-1" in node_ids:
                edges.append({"source": "REQ-1", "target": aid, "relation": "governs"})
            for sid in svc_ids[:3]:
                edges.append({"source": aid, "target": sid, "relation": "shapes"})

        # Risks & Threats linked from services
        risk_items = list((risks or {}).get("risks") or [])
        for idx, r in enumerate(risk_items[:10], start=1):
            title = r.get("title", f"Risk {idx}") if isinstance(r, dict) else str(r)
            rid = f"RSK-{idx}"
            add_node(rid, "risk", str(title)[:140], {"severity": r.get("severity", "Medium") if isinstance(r, dict) else "Medium"})
            if svc_ids:
                edges.append({"source": svc_ids[(idx - 1) % len(svc_ids)], "target": rid, "relation": "threatened_by"})

        # Compliance controls linked from services & risks
        ctl_idx = 0
        for fw in (compliance or {}).get("frameworks") or []:
            fw_name = fw.get("name", "Compliance") if isinstance(fw, dict) else str(fw)
            for ctrl in (fw.get("controls") or [])[:4] if isinstance(fw, dict) else []:
                ctl_idx += 1
                cid = f"CTL-{ctl_idx}"
                add_node(cid, "control", f"{fw_name}: {ctrl}"[:140])
                if svc_ids:
                    edges.append({"source": svc_ids[(ctl_idx - 1) % len(svc_ids)], "target": cid, "relation": "enforces"})

        # Terraform resources linked from services
        tf_matches = re.findall(r'resource\s+"([^"]+)"\s+"([^"]+)"', terraform_hcl or "")
        for idx, (rtype, rname) in enumerate(tf_matches[:20], start=1):
            tid = f"TF-{rtype}.{rname}"
            add_node(tid, "terraform", f"{rtype}.{rname}")
            if svc_ids:
                edges.append({"source": svc_ids[(idx - 1) % len(svc_ids)], "target": tid, "relation": "provisions"})

        return {
            "nodes": nodes,
            "edges": edges,
            "summary": {
                "total_nodes": len(nodes),
                "total_edges": len(edges),
                "requirements": sum(1 for n in nodes if n["kind"] == "requirement"),
                "services": sum(1 for n in nodes if n["kind"] in {"service", "datastore"}),
                "decisions": sum(1 for n in nodes if n["kind"] == "decision"),
                "risks": sum(1 for n in nodes if n["kind"] == "risk"),
                "controls": sum(1 for n in nodes if n["kind"] == "control"),
                "terraform_resources": sum(1 for n in nodes if n["kind"] == "terraform"),
            },
        }

    @staticmethod
    def impact_analysis(graph: dict[str, Any], target_node_id: str) -> dict[str, Any]:
        """Compute impacted upstream/downstream controls, requirements, and resources for a node."""
        edges = graph.get("edges") or []
        nodes_by_id = {n["id"]: n for n in (graph.get("nodes") or []) if isinstance(n, dict)}
        if target_node_id not in nodes_by_id:
            return {"target": target_node_id, "found": False, "impacted_nodes": []}

        adjacency: dict[str, set[str]] = {}
        for edge in edges:
            src, dst = edge.get("source"), edge.get("target")
            if src and dst:
                adjacency.setdefault(src, set()).add(dst)
                adjacency.setdefault(dst, set()).add(src)

        visited = {target_node_id}
        queue: deque[str] = deque([target_node_id])
        while queue:
            cur = queue.popleft()
            for nxt in adjacency.get(cur, ()):
                if nxt not in visited:
                    visited.add(nxt)
                    queue.append(nxt)

        impacted = [nodes_by_id[nid] for nid in visited if nid != target_node_id and nid in nodes_by_id]
        return {
            "target": target_node_id,
            "found": True,
            "impacted_count": len(impacted),
            "impacted_nodes": impacted,
        }

    @staticmethod
    def ingest_metrics(raw_metrics: list[dict[str, Any]]) -> dict[str, Any]:
        """Maps metric records to architecture node health and optimization flags."""
        node_health = {}
        optimization_insights = []

        for item in raw_metrics:
            metric_name = item.get("metric_name", "")
            node_id = item.get("node_id", "unknown")
            value = float(item.get("value", 0.0))

            if "cache_hit_ratio" in metric_name and value < 0.15:
                optimization_insights.append(
                    f"Node '{node_id}' exhibits low cache hit ratio ({value * 100:.1f}%). Guardian recommendation: Evaluate cache removal or TTL adjustment."
                )
                node_health[node_id] = "UNDERUTILIZED"
            elif "cpu_utilization" in metric_name and value > 85.0:
                optimization_insights.append(
                    f"Node '{node_id}' exhibits high CPU pressure ({value:.1f}%). Guardian recommendation: Auto-scaling trigger."
                )
                node_health[node_id] = "HIGH_LOAD"

        return {
            "telemetry_nodes_scanned": len(raw_metrics),
            "node_health": node_health,
            "optimization_insights": optimization_insights,
        }
