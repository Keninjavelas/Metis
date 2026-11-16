"""What-If Analysis Cache.

Caches custom and precomputed what-if architectural perturbation results in Redis
when available, falling back to a process-local TTL dictionary otherwise. Keys are
scoped by project, run, normalized question hash, affected artifacts, and a hash of
project requirements so requirement edits automatically invalidate stale answers.
"""

from __future__ import annotations

import hashlib
import json
import re
from datetime import UTC, datetime, timedelta
from typing import Any

from app.core.config import settings

try:
    import redis  # type: ignore
except Exception:  # pragma: no cover
    redis = None  # type: ignore


def _normalize_question(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip().lower())


class WhatIfCache:
    """Cache for what-if analysis results with Redis primary + in-memory TTL fallback."""

    def __init__(self, *, redis_url: str | None = None, ttl_hours: int = 24):
        self.cache_ttl = timedelta(hours=ttl_hours)
        self._memory_store: dict[str, tuple[datetime, dict[str, Any]]] = {}
        self._redis_client: Any = None
        url = redis_url if redis_url is not None else getattr(settings, "redis_url", None)
        if url and redis is not None:
            try:
                client = redis.from_url(url, decode_responses=True, socket_connect_timeout=0.5, socket_timeout=0.5)
                client.ping()
                self._redis_client = client
            except Exception:
                self._redis_client = None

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
        normalized_q = _normalize_question(change_description)
        q_hash = hashlib.sha256(normalized_q.encode("utf-8")).hexdigest()[:24]
        key_data = f"{project_id}:{run_id}:{q_hash}:{','.join(sorted(affected_artifacts))}"
        if requirement_hash:
            key_data += f":{requirement_hash}"
        return "metis:whatif:" + hashlib.sha256(key_data.encode("utf-8")).hexdigest()

    def _generate_requirement_hash(self, source_text: str) -> str:
        return hashlib.sha256((source_text or "").encode("utf-8")).hexdigest()

    def get_cached_result(
        self,
        project_id: str,
        run_id: str,
        change_description: str,
        affected_artifacts: list[str],
        project_source_text: str | None = None,
        project_updated_at: datetime | None = None,
    ) -> dict[str, Any] | None:
        del project_updated_at
        requirement_hash = self._generate_requirement_hash(project_source_text) if project_source_text else None
        cache_key = self._generate_cache_key(
            project_id,
            run_id,
            change_description,
            affected_artifacts,
            requirement_hash,
        )

        now = datetime.now(UTC)
        # 1. Check in-memory TTL store
        mem_entry = self._memory_store.get(cache_key)
        if mem_entry is not None:
            expires_at, payload = mem_entry
            if expires_at > now:
                return dict(payload, cached=True)
            self._memory_store.pop(cache_key, None)

        # 2. Check Redis if configured and reachable
        if self._redis_client is not None:
            try:
                raw = self._redis_client.get(cache_key)
                if raw:
                    loaded = json.loads(raw)
                    if isinstance(loaded, dict):
                        self._memory_store[cache_key] = (now + self.cache_ttl, loaded)
                        return dict(loaded, cached=True)
            except Exception:
                pass

        # 3. Precomputed scenario fast-path
        for scenario_key, scenario_desc in self.precomputed_scenarios.items():
            if scenario_desc.lower() in change_description.lower():
                return {
                    "cached": True,
                    "scenario": scenario_key,
                    "precomputed": True,
                    "recommendation": "proceed_with_caution",
                    "analysis": {
                        "title": f"Precomputed Analysis: {scenario_desc}",
                        "answer": (
                            f"This is a common scenario. {scenario_desc} typically requires updating network "
                            "configuration, re-deploying resources, and may involve data migration. Estimated time: 2-4 hours."
                        ),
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
        result: dict[str, Any],
        project_source_text: str | None = None,
    ) -> None:
        requirement_hash = self._generate_requirement_hash(project_source_text) if project_source_text else None
        cache_key = self._generate_cache_key(
            project_id,
            run_id,
            change_description,
            affected_artifacts,
            requirement_hash,
        )
        now = datetime.now(UTC)
        expires_at = now + self.cache_ttl
        payload = dict(result)
        self._memory_store[cache_key] = (expires_at, payload)

        if self._redis_client is not None:
            try:
                ttl_seconds = max(1, int(self.cache_ttl.total_seconds()))
                self._redis_client.setex(cache_key, ttl_seconds, json.dumps(payload, default=str))
            except Exception:
                pass

    def invalidate(
        self,
        project_id: str,
        run_id: str,
        change_description: str,
        affected_artifacts: list[str],
        project_source_text: str | None = None,
    ) -> None:
        requirement_hash = self._generate_requirement_hash(project_source_text) if project_source_text else None
        cache_key = self._generate_cache_key(
            project_id, run_id, change_description, affected_artifacts, requirement_hash
        )
        self._memory_store.pop(cache_key, None)
        if self._redis_client is not None:
            try:
                self._redis_client.delete(cache_key)
            except Exception:
                pass

    def is_precomputed_scenario(self, change_description: str) -> bool:
        change_lower = change_description.lower()
        return any(
            scenario_desc.lower() in change_lower
            for scenario_desc in self.precomputed_scenarios.values()
        )

    def get_precomputed_scenarios(self) -> dict[str, str]:
        return self.precomputed_scenarios


# Singleton instance
cache = WhatIfCache()
