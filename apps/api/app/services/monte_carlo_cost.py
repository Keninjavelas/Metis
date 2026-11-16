"""
Monte Carlo Cost Simulator (Pillar 1 - Validation Expansion)

Runs stochastic Monte Carlo simulations (10,000 runs) over infrastructure
workload models to predict p50, p90, and p99 monthly bill probability distributions.
"""

import random
from typing import Any


class MonteCarloCostSimulator:
    """
    Stochastic cloud infrastructure cost prediction engine.
    """

    @staticmethod
    def run_simulation(
        base_monthly_cost: float,
        num_simulations: int = 10000,
        variance_factor: float = 0.30,
        component_breakdown: dict[str, float] | None = None,
    ) -> dict[str, Any]:
        """
        Executes stochastic runs with random traffic spikes and data egress variations.

        When `component_breakdown` is supplied (either explicit `elastic_compute` /
        `elastic_egress` / `fixed_base`, or standard `compute` / `networking` /
        `storage` / `managed_services`), traffic surges amplify autoscaled compute
        and network egress proportionally more than fixed VPC/database baselines.
        """
        if base_monthly_cost <= 0:
            base_monthly_cost = 150.0  # Baseline fallback

        elastic_compute = 0.0
        elastic_egress = 0.0
        fixed_base = 0.0
        use_component_model = False

        if component_breakdown:
            if any(k in component_breakdown for k in ("elastic_compute", "elastic_egress", "fixed_base")):
                elastic_compute = max(0.0, float(component_breakdown.get("elastic_compute", 0.0)))
                elastic_egress = max(0.0, float(component_breakdown.get("elastic_egress", 0.0)))
                fixed_base = max(0.0, float(component_breakdown.get("fixed_base", 0.0)))
                use_component_model = (elastic_compute + elastic_egress + fixed_base) > 0
            elif any(k in component_breakdown for k in ("compute", "networking", "storage", "managed_services")):
                elastic_compute = max(0.0, float(component_breakdown.get("compute", 0.0)))
                elastic_egress = max(0.0, float(component_breakdown.get("networking", 0.0)) * 0.65)
                fixed_networking = max(0.0, float(component_breakdown.get("networking", 0.0)) * 0.35)
                fixed_base = max(
                    0.0,
                    float(component_breakdown.get("storage", 0.0))
                    + float(component_breakdown.get("managed_services", 0.0))
                    + fixed_networking,
                )
                use_component_model = (elastic_compute + elastic_egress + fixed_base) > 0

        if use_component_model:
            component_total = elastic_compute + elastic_egress + fixed_base
            scale = base_monthly_cost / component_total if component_total > 0 else 1.0
            elastic_compute *= scale
            elastic_egress *= scale
            fixed_base *= scale

        simulated_costs: list[float] = []
        for _ in range(num_simulations):
            spike_event = random.random() < 0.05  # 5% chance of major traffic surge
            if use_component_model:
                fixed_mult = max(0.92, 1.0 + random.gauss(0, variance_factor * 0.15))
                compute_mult = max(0.65, 1.0 + random.gauss(0, variance_factor * 0.65))
                egress_mult = max(0.55, 1.0 + random.gauss(0, variance_factor * 0.85))
                if spike_event:
                    surge = random.uniform(1.5, 3.0)
                    compute_mult *= surge
                    egress_mult *= surge * random.uniform(1.05, 1.35)
                run_cost = (
                    (fixed_base * fixed_mult)
                    + (elastic_compute * compute_mult)
                    + (elastic_egress * egress_mult)
                )
            else:
                spike_multiplier = 1.0 + (random.gauss(0, variance_factor / 2))
                if spike_event:
                    spike_multiplier *= random.uniform(1.5, 3.0)
                run_cost = max(base_monthly_cost * 0.5, base_monthly_cost * spike_multiplier)

            simulated_costs.append(run_cost)

        simulated_costs.sort()

        p50_idx = int(num_simulations * 0.50)
        p90_idx = int(num_simulations * 0.90)
        p99_idx = int(num_simulations * 0.99)

        return {
            "num_simulations": num_simulations,
            "base_monthly_usd": round(base_monthly_cost, 2),
            "p50_estimated_usd": round(simulated_costs[p50_idx], 2),
            "p90_worst_case_usd": round(simulated_costs[p90_idx], 2),
            "p99_spike_case_usd": round(simulated_costs[p99_idx], 2),
            "max_simulated_usd": round(simulated_costs[-1], 2),
            "currency": "USD",
            "model_mode": "component_weighted" if use_component_model else "aggregate",
        }
