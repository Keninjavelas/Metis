"""
Personality Matrix (Batch 2 - Feature 5)

Per-project preset configuration adjusting routing weights and validation rigor
(e.g., Cost-Saver vs. Security-First vs. Balanced).
"""

from typing import Dict, Any


PERSONALITY_PRESETS = {
    "cost_saver": {
        "name": "Aggressive Cost-Saver",
        "description": "Routes calls to cheaper/smaller models and prioritizes spot instances and serverless patterns.",
        "llm_preferred_provider": "gemini",
        "validation_rigor": "standard",
        "cost_weight_multiplier": 1.5,
        "security_weight_multiplier": 0.8
    },
    "security_first": {
        "name": "Security-Obsessed",
        "description": "Routes calls to GPT-4 / Claude Opus, forces zero-trust checks, and requires extra compliance validation.",
        "llm_preferred_provider": "openai",
        "validation_rigor": "strict",
        "cost_weight_multiplier": 0.7,
        "security_weight_multiplier": 1.8
    },
    "balanced": {
        "name": "Balanced Enterprise",
        "description": "Standard trade-offs between cost efficiency, latency, and security rigor.",
        "llm_preferred_provider": "openai",
        "validation_rigor": "standard",
        "cost_weight_multiplier": 1.0,
        "security_weight_multiplier": 1.0
    }
}


class PersonalityMatrixService:
    """
    Manages per-project personality settings and model routing weights.
    """

    @staticmethod
    def get_preset(preset_key: str) -> Dict[str, Any]:
        """Returns personality configuration for project."""
        return PERSONALITY_PRESETS.get(preset_key.lower(), PERSONALITY_PRESETS["balanced"])


personality_service = PersonalityMatrixService()
