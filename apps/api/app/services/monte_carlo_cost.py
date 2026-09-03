"""
Monte Carlo Cost Simulator (Pillar 1 - Validation Expansion)

Runs stochastic Monte Carlo simulations (10,000 runs) over infrastructure 
workload models to predict p50, p90, and p99 monthly bill probability distributions.
"""

import random
from typing import Dict, Any, List


class MonteCarloCostSimulator:
    """
    Stochastic cloud infrastructure cost prediction engine.
    """

    @staticmethod
    def run_simulation(
        base_monthly_cost: float,
        num_simulations: int = 10000,
        variance_factor: float = 0.30
    ) -> Dict[str, Any]:
        """
        Executes stochastic runs with random traffic spikes and data egress variations.
        """
        if base_monthly_cost <= 0:
            base_monthly_cost = 150.0  # Baseline fallback

        simulated_costs = []
        for _ in range(num_simulations):
            # Normal distribution around base cost with random load spikes
            spike_multiplier = 1.0 + (random.gauss(0, variance_factor / 2))
            if random.random() < 0.05:  # 5% chance of major traffic spike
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
            "currency": "USD"
        }
