import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.models.baseline import BaselineSnapshot
from app.models.entities import Organization, Project, SubscriptionTier, User, UserRole
from app.schemas.domain import GuideResponse
from app.services import entitlements
from app.services.auth import hash_password
from app.services.cloud_scanner import compute_state_delta, parse_tfstate_or_hcl_topology
from app.services.llm import (
    JSONHttpProvider,
    ProviderExecutionError,
    generate_or_fallback,
)


class _FlakyLiveProvider(JSONHttpProvider):
    provider_name = "flaky-live"
    default_model_name = "flaky-v1"
    retry_backoff_seconds = 0.0

    def __init__(self, responses):
        super().__init__(config=None)
        self._responses = list(responses)
        self.calls = 0

    async def _request(self, body, stream_queue=None):
        self.calls += 1
        item = self._responses.pop(0)
        if isinstance(item, Exception):
            raise item
        return item


@pytest.mark.asyncio
async def test_live_llm_retries_and_json_repair_succeed():
    req = httpx.Request("POST", "https://api.example.com/v1/chat")
    resp_429 = httpx.Response(429, request=req)
    provider = _FlakyLiveProvider(
        [
            httpx.HTTPStatusError("rate limited", request=req, response=resp_429),
            ("not valid json {{{", {"token_count": {"input": 10, "output": 5}}),
            (
                json.dumps(
                    {
                        "title": "Repaired Answer",
                        "answer": "Repaired JSON works.",
                        "key_points": ["k1"],
                        "suggested_questions": [],
                        "citations": [],
                    }
                ),
                {"token_count": {"input": 12, "output": 8}},
            ),
        ]
    )

    out, meta = await provider.generate_structured(
        task_name="guide_project_query",
        brief="Analyze architecture",
        response_model=GuideResponse,
    )
    assert out.title == "Repaired Answer"
    assert provider.calls == 3
    assert meta["execution_mode"] == "live"
    assert meta["token_count"]["input"] == 22


@pytest.mark.asyncio
async def test_generate_or_fallback_respects_provider_fallback_flag_and_records_reason(db, monkeypatch):
    class _BrokenProvider(JSONHttpProvider):
        provider_name = "openai"
        retry_backoff_seconds = 0.0

        async def _request(self, body, stream_queue=None):
            raise RuntimeError("upstream 503 outage")

    monkeypatch.setattr(
        "app.services.llm.ProviderResolver.resolve",
        lambda self, **kwargs: _BrokenProvider(),
    )

    # When provider_fallback=False, raise structured ProviderExecutionError
    monkeypatch.setattr(settings, "provider_fallback", False)
    with pytest.raises(ProviderExecutionError) as exc_info:
        await generate_or_fallback(
            db=db,
            task_name="guide_project_query",
            brief="Check topology",
            response_model=GuideResponse,
            is_demo=False,
        )
    assert exc_info.value.provider_name == "openai"

    # When provider_fallback=True, fallback transparently and record reason
    monkeypatch.setattr(settings, "provider_fallback", True)
    out, meta = await generate_or_fallback(
        db=db,
        task_name="guide_project_query",
        brief="Check topology",
        response_model=GuideResponse,
        is_demo=False,
    )
    assert isinstance(out, GuideResponse)
    assert meta["execution_mode"] == "deterministic_fallback"
    assert "upstream 503 outage" in meta["fallback_reason"]


def test_tfstate_and_hcl_topology_delta_and_sentinel_persists_baseline(db):
    hcl_baseline = """
    resource "aws_vpc" "main" {
      cidr_block = "10.0.0.0/16"
    }
    resource "aws_s3_bucket" "data" {
      bucket = "metis-data"
    }
    """
    parsed_hcl = parse_tfstate_or_hcl_topology(hcl_baseline, provider="aws")
    assert parsed_hcl["provider"] == "aws"
    assert "aws_vpc.main" in parsed_hcl["resources"]["aws_vpc"]

    tfstate_raw = json.dumps(
        {
            "version": 4,
            "resources": [
                {
                    "type": "aws_vpc",
                    "name": "main",
                    "instances": [{"attributes": {"id": "vpc-123", "cidr_block": "10.0.0.0/16"}}],
                }
            ],
        }
    )
    parsed_state = parse_tfstate_or_hcl_topology(tfstate_raw, provider="aws")
    assert "vpc-123" in parsed_state["resources"]["aws_vpc"]

    diff = compute_state_delta(
        {"resources": {"aws_vpc": {"vpc-123": {"cidr_block": "10.1.0.0/16"}}}},
        {"tfstate": tfstate_raw, "provider": "aws"},
    )
    assert "aws_vpc" in diff["modified"]

    # Sentinel /diff persists BaselineSnapshot when project exists
    org = Organization(name="Sentinel Org", subscription_tier=SubscriptionTier.PRO)
    db.add(org)
    db.flush()
    user = User(
        organization_id=org.id,
        email="sentinel@org.test",
        full_name="Sentinel Admin",
        role=UserRole.ADMIN,
        hashed_password=hash_password("StrongPass123!"),
    )
    project = Project(
        organization_id=org.id,
        name="Sentinel Project",
        description="VPC watcher",
        source_text="AWS VPC",
        frameworks=["SOC2"],
    )
    db.add_all([user, project])
    db.commit()

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: user
    try:
        with TestClient(app) as client:
            resp = client.post(
                "/api/v1/sentinel/diff",
                json={
                    "provider": "aws",
                    "project_id": project.id,
                    "drift_detected": True,
                    "diff": {"added": {"aws_vpc": [{"id": "vpc-999"}]}, "removed": {}, "modified": {}},
                },
            )
            assert resp.status_code == 202, resp.text
            body = resp.json()
            assert body["baseline_snapshot_id"] is not None
            snap = db.get(BaselineSnapshot, body["baseline_snapshot_id"])
            assert snap is not None
            assert snap.project_id == project.id
    finally:
        app.dependency_overrides.clear()


def test_quota_dependencies_enforce_guardian_and_monte_carlo_limits(db):
    org = Organization(name="Quota Org", subscription_tier=SubscriptionTier.STARTER)
    db.add(org)
    db.flush()
    user = User(
        organization_id=org.id,
        email="quota@org.test",
        full_name="Quota Owner",
        role=UserRole.ADMIN,
        hashed_password=hash_password("StrongPass123!"),
    )
    db.add(user)
    db.commit()

    # Starter allows 2 guardian scans/month and 10 monte_carlo runs/month
    entitlements.increment_usage(db, organization_id=org.id, metric="guardian_scans", amount=2)
    entitlements.increment_usage(db, organization_id=org.id, metric="monte_carlo_runs", amount=10)
    db.commit()

    with pytest.raises(entitlements.EntitlementError) as exc1:
        entitlements.require_guardian_scan_quota(db=db, current_user=user)
    assert exc1.value.status_code == 402

    with pytest.raises(entitlements.EntitlementError) as exc2:
        entitlements.require_monte_carlo_quota(db=db, current_user=user)
    assert exc2.value.status_code == 402
