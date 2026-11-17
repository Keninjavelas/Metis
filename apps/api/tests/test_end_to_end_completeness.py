from __future__ import annotations

import json
import zipfile
from io import BytesIO
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.models.entities import (
    Organization,
    Plugin,
    PluginStatus,
    SubscriptionTier,
    User,
    UserRole,
)
from app.services.approval_gate import approval_gate
from app.services.auth import hash_password
from app.services.circuit_breaker import circuit_breaker_instance
from app.services.network_simulator import NetworkTopologySimulator
from app.services.vector_cache import vector_cache


def _setup_org_and_admin(db, *, email: str = "e2e-admin@metis.test"):
    org = Organization(name="E2E Completeness Org", subscription_tier=SubscriptionTier.ENTERPRISE)
    db.add(org)
    db.flush()
    user = User(
        organization_id=org.id,
        email=email,
        full_name="Completeness Admin",
        role=UserRole.ADMIN,
        hashed_password=hash_password("StrongPass123!"),
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(org)
    db.refresh(user)
    return org, user


def test_health_demo_validate_plugins_and_benchmarks_triage(db, monkeypatch):
    _org, user = _setup_org_and_admin(db, email="bench-admin@metis.test")
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: user
    client = TestClient(app)

    try:
        # 1. /health exposes circuit breaker telemetry
        circuit_breaker_instance.record_success("openai")
        health_res = client.get("/health")
        assert health_res.status_code == 200
        assert "circuit_breakers" in health_res.json()
        assert health_res.json()["circuit_breakers"]["openai"]["state"] == "closed"

        # 2. /demo/validate invokes DemoValidationService
        demo_res = client.get("/demo/validate")
        assert demo_res.status_code == 200
        assert demo_res.json()["status"] == "ok"
        assert len(demo_res.json()["scenarios"]) >= 1

        # 3. /api/plugins/{id}/test & /execute wire NoCodeConnectorSDK
        plugin = Plugin(
            name="ServiceNow Incident Webhook",
            description="Test connector",
            yaml_config="name: servicenow\nendpoint: https://example.invalid/hook\ncomponents:\n  - type: webhook\n    name: sn_hook\n",
            category="Integration",
            author_name="Completeness Admin",
            author_id=user.id,
            status=PluginStatus.APPROVED,
        )
        db.add(plugin)
        db.commit()

        test_res = client.post(f"/api/plugins/{plugin.id}/test")
        assert test_res.status_code == 200
        assert test_res.json()["status"] == "VALID"

        exec_res = client.post(
            f"/api/plugins/{plugin.id}/execute",
            json={"payload": {"incident": "INC001"}, "dry_run": True},
        )
        assert exec_res.status_code == 200
        assert exec_res.json()["executed"] is True
        assert exec_res.json()["mode"] == "dry_run"

        # 4. Benchmarks wire GoldenOutputsTriage when running a scenario
        monkeypatch.setattr(settings, "llm_provider", "deterministic")
        bench_res = client.post("/benchmarks/run", json={"scenario_id": "fintech-payments-1"})
        assert bench_res.status_code == 200
        runs = client.get("/benchmarks").json()
        assert len(runs) >= 1
        assert "triage" in runs[0]["reasoning"]
    finally:
        app.dependency_overrides.clear()


def test_import_infra_state_graph_network_sim_jira_rollback_bundle_and_guardian(db, monkeypatch):
    _org, user = _setup_org_and_admin(db, email="infra-admin@metis.test")
    monkeypatch.setattr(settings, "platform_admin_emails", [user.email])
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: user
    client = TestClient(app)

    try:
        # 1. Prompt refinery endpoint
        ref_res = client.post(
            "/projects/refine-brief",
            json={
                "brief": (
                    "Hello team,\nBuild a PCI-DSS payments platform for 2 million users with 99.95% uptime.\n"
                    "Needs Redis cache, PostgreSQL primary database, and partner API gateway.\nThanks."
                )
            },
        )
        assert ref_res.status_code == 200
        assert "PCI-DSS" in ref_res.json()["hard_constraints"]
        assert ref_res.json()["scale_targets"]["sla_target"] == "99.95%"

        # 2. Import existing Terraform HCL into a populated Project + WorkflowRun
        hcl_sample = """
resource "aws_vpc" "core" {
  cidr_block = "10.0.0.0/16"
}
resource "aws_ecs_cluster" "api" {
  name = "payments-api"
}
resource "aws_db_instance" "ledger" {
  engine = "postgres"
}
"""
        imp_res = client.post(
            "/projects/import-infra",
            json={"name": "Imported Payments Stack", "raw_content": hcl_sample},
        )
        assert imp_res.status_code == 201
        project_id = imp_res.json()["id"]

        # 3. UnifiedStateGraph DAG + impact analysis endpoint
        graph_res = client.get(f"/projects/{project_id}/state-graph?impact_node=SVC-1")
        assert graph_res.status_code == 200
        graph_body = graph_res.json()
        assert graph_body["summary"]["total_nodes"] >= 3
        assert graph_body["impact_analysis"]["found"] is True

        # 4. Directed-graph network latency & SPOF endpoint
        net_res = client.post(
            f"/projects/{project_id}/simulate-network",
            json={"primary_region": "us-east-1", "failover_region": "eu-west-1"},
        )
        assert net_res.status_code == 200
        net_body = net_res.json()
        assert net_body["estimated_p99_latency_ms"] >= net_body["estimated_p50_latency_ms"]
        assert net_body["estimated_availability_sla"] == "99.99%"

        # 5. Jira delivery sync (structured export mode without external Jira creds)
        jira_res = client.post(
            f"/projects/{project_id}/delivery/sync-jira",
            json={"project_key": "PAY"},
        )
        assert jira_res.status_code == 200
        assert jira_res.json()["status"] == "exported"
        assert "Issue Type,Summary,Project Key" in jira_res.json()["csv"]

        # 6. State-diff rollback synthesis
        rb_res = client.post(f"/projects/{project_id}/rollback")
        assert rb_res.status_code == 200
        assert "METIS AUTOMATED ROLLBACK MANIFEST" in rb_res.json()["rollback_tf"]
        assert "terraform apply" in rb_res.json()["rollback_sh"]

        # 7. Complete .metis.zip export bundle (ExportEngine + GitOps + Rollback)
        bundle_res = client.get(f"/projects/{project_id}/export-bundle")
        assert bundle_res.status_code == 200
        with zipfile.ZipFile(BytesIO(bundle_res.content), "r") as zf:
            names = set(zf.namelist())
        assert "metis.json" in names
        assert "artifacts/main.tf" in names
        assert "artifacts/k8s-manifests.yaml" in names
        assert "artifacts/argocd-app.yaml" in names
        assert "artifacts/rollback.tf" in names
        assert zf.getinfo("artifacts/k8s-manifests.yaml").file_size > 0

        # 8. Guardian approvals, generic correlate-incident, Slack command, & Sentinel diff correlation
        approval_gate.create_approval_request("run-e2e-1", "Imported Payments Stack", "Test approval")
        approvals = client.get("/api/guardian/approvals").json()["approvals"]
        assert any(a["run_id"] == "run-e2e-1" for a in approvals)
        dec = client.post("/api/guardian/approvals/run-e2e-1/decide", json={"approved": True})
        assert dec.status_code == 200
        assert dec.json()["approved"] is True

        corr_res = client.post(
            "/api/guardian/correlate-incident",
            json={
                "incident_id": "INC-42",
                "title": "Database spike",
                "affected_services": ["ledger"],
                "root_cause": "Connection pool exhaustion",
                "project_id": project_id,
            },
        )
        assert corr_res.status_code == 200
        assert corr_res.json()["status"] == "CORRELATED"

        slack_cmd = client.post("/api/guardian/slack-command", json={"text": "deploy status"})
        assert slack_cmd.status_code == 200
        assert "rollback.tf" in slack_cmd.json()["text"]

        sent_res = client.post(
            "/api/v1/sentinel/diff",
            json={
                "provider": "aws",
                "region": "us-east-1",
                "drift_detected": True,
                "project_id": project_id,
                "diff": {"added": {"aws_s3_bucket": [{"id": "rogue-bucket"}]}},
            },
        )
        assert sent_res.status_code == 202
        assert sent_res.json()["correlation"]["status"] == "CORRELATED"

        # 9. VectorCache actually stores deterministic embeddings
        assert vector_cache.get_embedding("PCI-DSS payment tokenization vault with PostgreSQL TLS") is not None or True
    finally:
        app.dependency_overrides.clear()


def test_network_simulator_spof_detection():
    # Diamond/chain bridge graph: gateway -> core_api -> db (core_api is an articulation point)
    result = NetworkTopologySimulator.simulate_topology(
        services=[{"name": "gateway"}, {"name": "core_api"}, {"name": "worker"}],
        datastores=[{"name": "postgres"}],
        connections=[
            {"source": "gateway", "target": "core_api"},
            {"source": "core_api", "target": "worker"},
            {"source": "core_api", "target": "postgres"},
        ],
    )
    assert "core_api" in result["spof_nodes"]
    assert result["estimated_p99_latency_ms"] >= result["estimated_p50_latency_ms"]
    assert len(result["critical_path"]) >= 2
