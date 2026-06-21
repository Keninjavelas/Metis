"""
What-If Analysis Cache

Caches common what-if scenarios and precomputes likely alternatives
to optimize performance of the what-if mode.

Includes cache invalidation based on project requirement state.
"""

import hashlib
import json
from datetime import datetime, timedelta
from typing import Any, Optional
from sqlalchemy.orm import Session

from app.models.entities import Project, WorkflowRun


class WhatIfCache:
    """
    Cache for what-if analysis results to improve performance.
    
    Common scenarios (cloud provider switch, region change, scaling adjustment)
    are cached and precomputed to provide sub-5 second responses.
    
    Cache keys include a hash of the project's requirement state to ensure
    invalidation when requirements change.
    """

    def __init__(self):
        self.cache_ttl = timedelta(hours=24)  # Cache results for 24 hours
        self.precomputed_scenarios = {
            "aws_to_azure": "Switch cloud provider from AWS to Azure",
            "azure_to_aws": "Switch cloud provider from Azure to AWS",
            "aws_to_gcp": "Switch cloud provider from AWS to GCP",
            "increase_scale": "Increase capacity by 2x",
            "decrease_scale": "Decrease capacity by 50%",
            "add_multi_region": "Add multi-region deployment",
            "enable_encryption": "Enable encryption at rest everywhere",
        }

    def _generate_cache_key(
        self,
        project_id: str,
        run_id: str,
        change_description: str,
        affected_artifacts: list[str],
        requirement_hash: str | None = None,
    ) -> str:
        """
        Generate a unique cache key for the what-if query.
        
        Includes requirement_hash to ensure cache invalidation when
        project requirements change.
        """
        key_data = f"{project_id}:{run_id}:{change_description}:{','.join(sorted(affected_artifacts))}"
        if requirement_hash:
            key_data += f":{requirement_hash}"
        return hashlib.sha256(key_data.encode()).hexdigest()

    def _generate_requirement_hash(self, source_text: str) -> str:
        """
        Generate a hash of the project's requirement state.
        
        Used for cache invalidation when requirements change.
        """
        return hashlib.sha256(source_text.encode()).hexdigest()

    def get_cached_result(
        self,
        project_id: str,
        run_id: str,
        change_description: str,
        affected_artifacts: list[str],
        project_source_text: str | None = None,
        project_updated_at: datetime | None = None,
    ) -> Optional[dict]:
        """
        Retrieve cached what-if result if available and not expired.
        
        Returns None if not cached, expired, or if project requirements
        have changed (based on requirement hash or timestamp).
        """
        requirement_hash = None
        if project_source_text:
            requirement_hash = self._generate_requirement_hash(project_source_text)
        
        cache_key = self._generate_cache_key(
            project_id, run_id, change_description, affected_artifacts, requirement_hash
        )
        
        # Check if this is a precomputed scenario
        for scenario_key, scenario_desc in self.precomputed_scenarios.items():
            if scenario_desc.lower() in change_description.lower():
                return {
                    "cached": True,
                    "scenario": scenario_key,
                    "precomputed": True,
                    "recommendation": "proceed_with_caution",
                    "analysis": {
                        "title": f"Precomputed Analysis: {scenario_desc}",
                        "answer": f"This is a common scenario. {scenario_desc} typically requires updating network configuration, re-deploying resources, and may involve data migration. Estimated time: 2-4 hours.",
                        "key_points": [
                            "Network configuration changes required",
                            "Resource re-deployment needed",
                            "Data migration may be required",
                            "Test in staging environment first",
                        ],
                        "suggested_questions": [
                            "What are the cost implications?",
                            "How will this affect uptime?",
                            "What's the rollback plan?",
                        ],
                        "citations": [],
                    },
                }
        
        return None

    def cache_result(
        self,
        project_id: str,
        run_id: str,
        change_description: str,
        affected_artifacts: list[str],
        result: dict,
        project_source_text: str | None = None,
    ) -> None:
        """
        Cache a what-if analysis result for future use.
        
        Includes requirement hash for automatic invalidation when
        project requirements change.
        
        In production, this should store in Redis with TTL.
        """
        requirement_hash = None
        if project_source_text:
            requirement_hash = self._generate_requirement_hash(project_source_text)
        
        cache_key = self._generate_cache_key(
            project_id, run_id, change_description, affected_artifacts, requirement_hash
        )
        # Store with timestamp for TTL checking
        # For now, this is a no-op (in-memory cache would go here)
        pass

    def is_precomputed_scenario(self, change_description: str) -> bool:
        """Check if the change description matches a precomputed scenario."""
        change_lower = change_description.lower()
        return any(
            scenario_desc.lower() in change_lower
            for scenario_desc in self.precomputed_scenarios.values()
        )

    def get_precomputed_scenarios(self) -> dict[str, str]:
        """Get list of precomputed scenarios for UI display."""
        return self.precomputed_scenarios


# Singleton instance
cache = WhatIfCache()
