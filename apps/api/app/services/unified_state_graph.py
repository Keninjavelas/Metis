"""
Unified State Graph (USG) (Pillar 2 - Integration Expansion)

Ingests observability metrics (Prometheus/Datadog/CloudWatch) and maps real-time 
application telemetry onto the architecture graph (e.g., detecting low cache hit ratios).
"""

from typing import Dict, Any, List


class UnifiedStateGraph:
    """
    Observability & Telemetry Ingestion Engine mapping runtime metrics to architecture nodes.
    """

    @staticmethod
    def ingest_metrics(raw_metrics: List[Dict[str, Any]]) -> Dict[str, Any]:
        """
        Maps metric records to architecture node health and optimization flags.
        """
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
            "optimization_insights": optimization_insights
        }
