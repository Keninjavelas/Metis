"""Persist and retrieve cloud scan baselines.

The service stores snapshots in the database and mirrors the latest baseline
in Redis for a short TTL so repeated reads do not hammer the database.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any

from redis import Redis
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.baseline import BaselineSnapshot
from app.services.structured_logging import log as s_log

REDIS_TTL_SECONDS = 300


def _stable_json(value: Any) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, default=str)


def _checksum(payload: Any) -> str:
    return hashlib.sha256(_stable_json(payload).encode("utf-8")).hexdigest()


def _snapshot_payload(snapshot: Mapping[str, Any]) -> dict[str, Any]:
    payload = dict(snapshot)
    payload.setdefault("captured_at", datetime.now(UTC).isoformat())
    return payload


def _serialize_baseline(baseline: BaselineSnapshot) -> dict[str, Any]:
    return {
        "id": baseline.id,
        "project_id": baseline.project_id,
        "cloud_provider": baseline.cloud_provider,
        "snapshot_checksum": baseline.snapshot_checksum,
        "full_state_hash": baseline.full_state_hash,
        "captured_at": baseline.captured_at.isoformat() if baseline.captured_at else None,
        "state_snapshot": baseline.state_snapshot,
    }


def _deserialize_baseline(data: Mapping[str, Any]) -> BaselineSnapshot:
    captured_at = data.get("captured_at")
    if isinstance(captured_at, str):
        try:
            captured_at_dt = datetime.fromisoformat(captured_at)
        except ValueError:
            captured_at_dt = datetime.now(UTC)
    else:
        captured_at_dt = datetime.now(UTC)

    return BaselineSnapshot(
        id=str(data.get("id")),
        project_id=str(data.get("project_id")),
        cloud_provider=str(data.get("cloud_provider")),
        snapshot_checksum=str(data.get("snapshot_checksum")),
        full_state_hash=str(data.get("full_state_hash")),
        captured_at=captured_at_dt,
        state_snapshot=dict(data.get("state_snapshot") or {}),
    )


class BaselineService:
    def __init__(self, db: Session, redis_client: Redis | None = None):
        self.db = db
        self.redis = redis_client

    def _cache_key(self, project_id: str, provider: str) -> str:
        return f"baseline:{project_id}:{provider.lower()}"

    def _get_cache_client(self):
        if self.redis is not None:
            return self.redis
        try:
            from redis import Redis

            return Redis.from_url(settings.redis_url, decode_responses=True)
        except Exception:
            return None

    def _cache_set(self, cache_client, key: str, value: str) -> None:
        try:
            cache_client.set(key, value, ex=REDIS_TTL_SECONDS)
        except (AttributeError, TypeError):
            # Compatibility path for lightweight test doubles that only expose setex().
            cache_client.setex(key, REDIS_TTL_SECONDS, value)

    def save_snapshot(self, project_id: str, provider: str, snapshot: Mapping[str, Any]) -> BaselineSnapshot:
        payload = _snapshot_payload(snapshot)
        resources_payload = payload.get("resources", payload)
        snapshot_checksum = _checksum(resources_payload)
        full_state_hash = _checksum(payload)

        baseline = BaselineSnapshot(
            project_id=project_id,
            cloud_provider=provider.lower(),
            snapshot_checksum=snapshot_checksum,
            full_state_hash=full_state_hash,
            captured_at=datetime.now(UTC),
            state_snapshot=dict(payload),
        )
        self.db.add(baseline)
        self.db.commit()
        self.db.refresh(baseline)

        # Structured log for baseline save
        try:
            s_log("info", "Saved baseline snapshot", project_id=project_id, cloud_provider=provider, snapshot_checksum=snapshot_checksum, full_state_hash=full_state_hash)
        except Exception:
            pass

        cache_client = self._get_cache_client()
        if cache_client is not None:
            try:
                self._cache_set(
                    cache_client,
                    self._cache_key(project_id, provider),
                    _stable_json(_serialize_baseline(baseline)),
                )
            except Exception:
                pass

        return baseline

    def get_latest_baseline(self, project_id: str, provider: str) -> BaselineSnapshot | None:
        cache_client = self._get_cache_client()
        cache_key = self._cache_key(project_id, provider)
        if cache_client is not None:
            try:
                cached = cache_client.get(cache_key)
                if cached:
                    parsed = json.loads(cached)
                    try:
                        s_log("info", "Baseline cache hit", project_id=project_id, cloud_provider=provider)
                    except Exception:
                        pass
                    return _deserialize_baseline(parsed)
            except Exception:
                pass

        baseline = self.db.scalar(
            select(BaselineSnapshot)
            .where(
                BaselineSnapshot.project_id == project_id,
                BaselineSnapshot.cloud_provider == provider.lower(),
            )
            .order_by(BaselineSnapshot.captured_at.desc(), BaselineSnapshot.id.desc())
        )

        if baseline is not None and cache_client is not None:
            try:
                self._cache_set(cache_client, cache_key, _stable_json(_serialize_baseline(baseline)))
            except Exception:
                pass
        try:
            if baseline is not None:
                s_log("info", "Baseline loaded from DB", project_id=project_id, cloud_provider=provider)
            else:
                s_log("info", "No baseline found", project_id=project_id, cloud_provider=provider)
        except Exception:
            pass

        return baseline


__all__ = ["BaselineService", "BaselineSnapshot"]
