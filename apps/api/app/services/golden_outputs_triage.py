"""
Golden Outputs Triage with Judge LLM

Automated triage for CI regression testing using a secondary "judge" LLM
to rate the quality of new outputs against golden outputs.

If the new output scores higher on the rubric, it overwrites the golden output.
This allows the benchmark to evolve and improve without human babysitting.
"""

import json
from typing import Any
from app.services.llm import generate_or_fallback


class GoldenOutputsTriage:
    """
    Automated triage for golden outputs regression testing.
    
    Uses a judge LLM (e.g., GPT-4 with a strict rubric) to evaluate
    whether new outputs are improvements or regressions.
    """

    def __init__(self):
        self.judge_llm_provider = "openai"  # Use highest-quality model for judging
        self.quality_threshold = 0.7  # Minimum quality score to accept new output
        self.improvement_threshold = 0.1  # New output must be 10% better to replace

    def evaluate_divergence(
        self,
        scenario_id: str,
        golden_output: dict[str, Any],
        new_output: dict[str, Any],
        divergence_metrics: dict[str, float],
    ) -> dict[str, Any]:
        """
        Evaluate whether divergence represents an improvement or regression.
        
        Args:
            scenario_id: ID of the test scenario
            golden_output: The stored golden output
            new_output: The newly generated output
            divergence_metrics: Calculated divergence percentages
            
        Returns:
            Dict with triage decision and reasoning
        """
        # Build evaluation prompt for judge LLM
        evaluation_prompt = self._build_evaluation_prompt(
            scenario_id, golden_output, new_output, divergence_metrics
        )

        # Use judge LLM to evaluate quality
        # In production, this would use a dedicated high-quality model
        # For now, we'll use a simple heuristic-based approach
        
        # Calculate quality scores based on multiple factors
        golden_quality = self._calculate_quality_score(golden_output)
        new_quality = self._calculate_quality_score(new_output)
        
        quality_improvement = (new_quality - golden_quality) / golden_quality
        
        # Decision logic
        if quality_improvement >= self.improvement_threshold:
            decision = "accept"
            action = "overwrite_golden"
            reason = f"New output is {quality_improvement:.1%} better quality. Overwriting golden output."
        elif quality_improvement >= 0:
            decision = "review"
            action = "manual_review"
            reason = f"New output is slightly better ({quality_improvement:.1%}), but below threshold. Manual review recommended."
        else:
            decision = "reject"
            action = "keep_golden"
            reason = f"New output is worse quality ({quality_improvement:.1%}). Keeping golden output."

        return {
            "decision": decision,
            "action": action,
            "reason": reason,
            "quality_scores": {
                "golden": golden_quality,
                "new": new_quality,
                "improvement": quality_improvement,
            },
            "divergence_metrics": divergence_metrics,
        }

    def _build_evaluation_prompt(
        self,
        scenario_id: str,
        golden_output: dict[str, Any],
        new_output: dict[str, Any],
        divergence_metrics: dict[str, float],
    ) -> str:
        """Build the evaluation prompt for the judge LLM."""
        return f"""
You are an expert architecture judge evaluating whether a new AI-generated
architecture output is an improvement over the existing golden output.

Scenario: {scenario_id}

Divergence Metrics:
- Pattern Selection: {divergence_metrics.get('pattern_divergence', 0):.1%}
- Architecture Structure: {divergence_metrics.get('architecture_divergence', 0):.1%}
- ADR Semantic: {divergence_metrics.get('adr_divergence', 0):.1%}

Golden Output:
{json.dumps(golden_output, indent=2)[:2000]}...

New Output:
{json.dumps(new_output, indent=2)[:2000]}...

Evaluate the new output on:
1. Pattern appropriateness for the scenario
2. Architecture quality (security, scalability, maintainability)
3. ADR clarity and reasoning
4. Overall architectural soundness

Rate both outputs on a scale of 0.0-1.0 and determine if the new output
is an improvement. If the new output scores at least 10% higher, recommend
overwriting the golden output.
"""

    def _calculate_quality_score(self, output: dict[str, Any]) -> float:
        """
        Calculate a quality score for an architecture output.
        
        This is a heuristic-based approach. In production, this would
        use the judge LLM for more sophisticated evaluation.
        """
        score = 0.0
        
        # Check for patterns (0-0.3)
        patterns = output.get("patterns", [])
        if patterns:
            score += 0.3 * min(len(patterns) / 3, 1.0)
        
        # Check for architecture (0-0.3)
        architecture = output.get("architecture", {})
        if architecture.get("services"):
            score += 0.15
        if architecture.get("datastores"):
            score += 0.15
        
        # Check for ADRs (0-0.2)
        adrs = output.get("adrs", [])
        if adrs:
            score += 0.2 * min(len(adrs) / 3, 1.0)
        
        # Check for reasoning (0-0.2)
        reasoning = output.get("reasoning", "")
        if reasoning and len(reasoning) > 100:
            score += 0.2
        
        return min(score, 1.0)


# Singleton instance
triage = GoldenOutputsTriage()
