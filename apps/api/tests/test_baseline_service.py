from __future__ import annotations

import json

from app.models.baseline import BaselineSnapshot
from app.models.entities import Organization, Project
from app.services.baseline_service import BaselineService


class _FakeRedis:
    def __init__(self):
        self.storage: dict[str, tuple[str, int]] = {}

    def setex(self, key: str, ttl: int, value: str) -> None:
        self.storage[key] = (value, ttl)

    def get(self, key: str):
        entry = self.storage.get(key)
        return entry[0] if entry else None


def _make_project(db) -> Project:
    org = Organization(name="Baseline Org")
    db.add(org)
    db.flush()
    project = Project(
        organization_id=org.id,
        name="Baseline Project",
        description="Test project",
        source_text="Track cloud drift",
        frameworks=["PCI DSS"],
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


def test_save_snapshot_persists_and_caches_latest_baseline(db):
    project = _make_project(db)
    fake_redis = _FakeRedis()
    service = BaselineService(db, redis_client=fake_redis)

    snapshot = {
        "provider": "aws",
        "resources": {"ec2": {"i-001": {"id": "i-001", "name": "api", "state": "running"}}},
    }

    baseline = service.save_snapshot(project.id, "aws", snapshot)

    assert baseline.id
    assert baseline.project_id == project.id
    assert baseline.cloud_provider == "aws"
    assert baseline.snapshot_checksum
    assert baseline.full_state_hash

    persisted = db.scalar(
        __import__("sqlalchemy").select(BaselineSnapshot).where(BaselineSnapshot.id == baseline.id)
    )
    assert persisted is not None
    assert persisted.state_snapshot["provider"] == "aws"

    cache_key = f"baseline:{project.id}:aws"
    assert cache_key in fake_redis.storage
    cached_payload = json.loads(fake_redis.storage[cache_key][0])
    assert cached_payload["project_id"] == project.id
    assert fake_redis.storage[cache_key][1] == 300


def test_get_latest_baseline_prefers_cache_over_database(db):
    project = _make_project(db)
    fake_redis = _FakeRedis()
    service = BaselineService(db, redis_client=fake_redis)

    cached_baseline = {
        "id": "baseline-123",
        "project_id": project.id,
        "cloud_provider": "aws",
        "snapshot_checksum": "abc123",
        "full_state_hash": "def456",
        "captured_at": "2026-07-25T00:00:00+00:00",
        "state_snapshot": {"provider": "aws", "resources": {"ec2": {}}},
    }
    fake_redis.setex(f"baseline:{project.id}:aws", 300, json.dumps(cached_baseline))

    def _fail_scalar(*args, **kwargs):
        raise AssertionError("Database should not be queried when Redis has the latest baseline")

    db.scalar = _fail_scalar  # type: ignore[method-assign]

    baseline = service.get_latest_baseline(project.id, "aws")

    assert baseline is not None
    assert baseline.id == "baseline-123"
    assert baseline.project_id == project.id
    assert baseline.cloud_provider == "aws"


def test_get_latest_baseline_returns_most_recent_row(db):
    project = _make_project(db)
    service = BaselineService(db, redis_client=_FakeRedis())

    first = service.save_snapshot(project.id, "aws", {"provider": "aws", "resources": {"ec2": {"i-001": {"id": "i-001"}}}})
    second = service.save_snapshot(project.id, "aws", {"provider": "aws", "resources": {"ec2": {"i-002": {"id": "i-002"}}}})

    latest = service.get_latest_baseline(project.id, "aws")

    assert latest is not None
    assert latest.id == second.id
    assert latest.state_snapshot["resources"]["ec2"]["i-002"]["id"] == "i-002"
    assert first.id != second.id