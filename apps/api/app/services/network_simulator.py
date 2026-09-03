"""
Network Topology Simulator (Pillar 1 - Validation Expansion)

Simulates network latency, hop bounds, and cross-region bandwidth overhead
for generated architecture configurations before IaC provisioning.
"""

import math
from typing import Dict, Any, List, Optional


REGION_LATENCY_MATRIX = {
    ("us-east-1", "us-east-1"): 2.0,
    ("us-east-1", "us-west-2"): 65.0,
    ("us-east-1", "eu-west-1"): 85.0,
    ("us-east-1", "ap-southeast-1"): 220.0,
}


class NetworkTopologySimulator:
    """
    Validates architectural network graphs for latency bounds and throughput limits.
    """

    @staticmethod
    def estimate_hop_latency(source_region: str, target_region: str) -> float:
        """Calculates latency in ms between regions."""
        pair = (source_region.lower(), target_region.lower())
        rev_pair = (target_region.lower(), source_region.lower())
        return REGION_LATENCY_MATRIX.get(pair, REGION_LATENCY_MATRIX.get(rev_pair, 45.0))

    @classmethod
    def simulate_topology(
        cls,
        services: List[Dict[str, Any]],
        primary_region: str = "us-east-1",
        failover_region: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Simulates network graph execution and flags high-latency hops (>150ms).
        """
        warnings = []
        max_latency = 5.0  # intra-AZ baseline

        if failover_region and failover_region != primary_region:
            cross_region_lat = cls.estimate_hop_latency(primary_region, failover_region)
            max_latency = max(max_latency, cross_region_lat)
            if cross_region_lat > 150.0:
                warnings.append(
                    f"High latency warning: Cross-region link {primary_region} -> {failover_region} ({cross_region_lat}ms) exceeds SLA thresholds."
                )

        # Evaluate topology node connections
        total_hops = len(services)
        estimated_p99_ms = max_latency + (total_hops * 1.5)

        return {
            "primary_region": primary_region,
            "failover_region": failover_region,
            "total_simulated_hops": total_hops,
            "estimated_p99_latency_ms": round(estimated_p99_ms, 2),
            "latency_sla_passed": estimated_p99_ms <= 200.0,
            "warnings": warnings
        }
