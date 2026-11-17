from __future__ import annotations

import asyncio
import json
import math
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.models.entities import (
    AuditEvent,
    GuardianSettings,
    KnowledgeChunk,
    Organization,
    Project,
    SubscriptionTier,
    User,
    UserRole,
    WorkflowRun,
)
from app.schemas.domain import GuideResponse
from app.services.approval_gate import approval_gate
from app.services.artifacts import ArtifactService
from app.services.auth import hash_password
from app.services.circuit_breaker import ProviderState, circuit_breaker_instance
from app.services.cloud_scanner import AzureScanner, GCPScanner
from app.services.guardian_orchestrator import GuardianOrchestrator
from app.services.knowledge import cosine_similarity, embed_text, search_knowledge
from app.services.llm import JSONHttpProvider, generate_or_fallback
from app.services.prompt_refinery import Tier0PromptRefinery
from app.services.rollback_engine import RollbackEngine
from app.services.universal_deploy import UniversalDeployService


async def _collect(stream):
    return [json.loads(chunk) async for chunk in stream]


@pytest.mark.asyncio
async def test_universal_deploy_supports_aws_azure_and_gcp_credentials(monkeypatch):
    monkeypatch.setattr(settings, "simulation_mode_enabled", False)
    service = UniversalDeployService()
    assert service.REAL_TERRAFORM_TARGETS == frozenset({"aws", "azure", "gcp"})

    async def fake_code(_project_id, _db):
        return 'terraform { required_version = ">= 1.5.0" }\n'

    monkeypatch.setattr(service, "get_terraform_code", fake_code)

    # Azure credential injection test
    captured_az: dict = {}

    async def fake_exec_az(*args, **kwargs):
        captured_az["env"] = dict(kwargs["env"])
        captured_az["tfvars"] = (Path(kwargs["cwd"]) / "terraform.tfvars").read_text()
        raise FileNotFoundError("terraform")

    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake_exec_az)
    az_events = await _collect(
        service.deploy(
            "p-az",
            "azure",
            None,
            {
                "arm_client_id": "az-client",
                "arm_client_secret": "az-secret",
                "arm_tenant_id": "az-tenant",
                "arm_subscription_id": "az-sub",
                "azure_location": "westeurope",
            },
        )
    )
    assert captured_az["env"]["ARM_CLIENT_ID"] == "az-client"
    assert captured_az["env"]["ARM_CLIENT_SECRET"] == "az-secret"
    assert captured_az["env"]["ARM_TENANT_ID"] == "az-tenant"
    assert captured_az["env"]["ARM_SUBSCRIPTION_ID"] == "az-sub"
    assert 'azure_location = "westeurope"' in captured_az["tfvars"]
    assert "az-secret" not in captured_az["tfvars"]
    assert "AZURE" in az_events[-1]["message"]

    # GCP inline service account injection test
    captured_gcp: dict = {}

    async def fake_exec_gcp(*args, **kwargs):
        captured_gcp["env"] = dict(kwargs["env"])
        captured_gcp["tfvars"] = (Path(kwargs["cwd"]) / "terraform.tfvars").read_text()
        creds_file = Path(captured_gcp["env"]["GOOGLE_APPLICATION_CREDENTIALS"])
        captured_gcp["sa_file_exists"] = creds_file.exists()
        captured_gcp["sa_file_contents"] = creds_file.read_text(encoding="utf-8")
        raise FileNotFoundError("terraform")

    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake_exec_gcp)
    sa_blob = {
        "type": "service_account",
        "project_id": "metis-prod-gcp",
        "private_key_id": "key-1",
        "client_email": "runner@metis-prod-gcp.iam.gserviceaccount.com",
    }
    gcp_events = await _collect(
        service.deploy(
            "p-gcp",
            "gcp",
            None,
            {"gcp_credentials": sa_blob, "gcp_project": "metis-prod-gcp"},
        )
    )
    assert captured_gcp["sa_file_exists"] is True
    assert "runner@metis-prod-gcp.iam.gserviceaccount.com" in captured_gcp["sa_file_contents"]
    assert captured_gcp["env"]["GOOGLE_PROJECT"] == "metis-prod-gcp"
    assert "private_key_id" not in captured_gcp["tfvars"]
    assert "GCP" in gcp_events[-1]["message"]


def test_gcp_scanner_inline_credentials_and_azure_resource_mapping(monkeypatch):
    # Verify GCPScanner parses inline service-account JSON without NotImplementedError
    captured_creds = {}

    class _DummySACreds:
        @staticmethod
        def from_service_account_info(info):
            captured_creds.update(info)
            return SimpleNamespace(project_id=info.get("project_id"))

    class _DummyProjectsClient:
        def __init__(self, *, credentials=None):
            self.credentials = credentials

        def search_projects(self):
            return [{"name": "projects/123", "project_id": "metis-gcp-demo", "display_name": "Metis Demo", "state": "ACTIVE"}]

    monkeypatch.setattr("google.oauth2.service_account.Credentials", _DummySACreds)
    monkeypatch.setattr("google.cloud.resourcemanager_v3.ProjectsClient", _DummyProjectsClient)

    scanner = GCPScanner(
        {
            "gcp_credentials": json.dumps(
                {
                    "type": "service_account",
                    "project_id": "metis-gcp-demo",
                    "client_email": "sa@metis-gcp-demo.iam.gserviceaccount.com",
                    "private_key": "placeholder-key-not-used",
                }
            )
        }
    )
    snapshot = scanner.scan(["ec2", "vpc"])
    assert captured_creds["project_id"] == "metis-gcp-demo"
    assert snapshot["provider"] == "gcp"
    assert snapshot["resource_counts"]["ec2"] == 1

    # Verify AzureScanner maps native Azure ARM resource types into canonical buckets
    azure_resources = [
        SimpleNamespace(id="/sub/vm-1", name="api-vm", location="eastus", type="Microsoft.Compute/virtualMachines"),
        SimpleNamespace(id="/sub/sa-1", name="datalake", location="eastus", type="Microsoft.Storage/storageAccounts"),
        SimpleNamespace(id="/sub/sql-1", name="coredb", location="eastus", type="Microsoft.Sql/servers"),
        SimpleNamespace(id="/sub/vnet-1", name="corevnet", location="eastus", type="Microsoft.Network/virtualNetworks"),
    ]
    az_scanner = AzureScanner(
        {"azure_subscription_id": "sub-1"},
        client_factory=lambda _c: SimpleNamespace(resources=SimpleNamespace(list=lambda: azure_resources)),
    )
    az_snap = az_scanner.scan(["ec2", "s3", "rds", "vpc"])
    assert az_snap["resource_counts"] == {"ec2": 1, "s3": 1, "rds": 1, "vpc": 1}


def test_knowledge_feature_hashing_embeddings_and_ranking(db, monkeypatch):
    monkeypatch.setattr(settings, "llm_provider", "deterministic")
    monkeypatch.setattr(settings, "openai_api_key", None)
    monkeypatch.setattr(settings, "gemini_api_key", None)

    v1 = embed_text("PCI-DSS payment tokenization vault with PostgreSQL TLS")
    v2 = embed_text("Kubernetes horizontal pod autoscaler metrics CPU")
    assert len(v1) == 1536
    norm1 = math.sqrt(sum(x * x for x in v1))
    assert abs(norm1 - 1.0) < 1e-6
    assert cosine_similarity(v1, v1) > 0.99
    assert cosine_similarity(v1, v2) < 0.7

    org = Organization(name="RAG Test Org", subscription_tier=SubscriptionTier.PRO)
    db.add(org)
    db.flush()
    project = Project(organization_id=org.id, name="RAG FinTech", source_text="PCI payment vault")
    db.add(project)
    db.flush()

    db.add_all(
        [
            KnowledgeChunk(
                organization_id=org.id,
                project_id=project.id,
                resource_type="architecture",
                content="Service: Payment Tokenization Vault. Stores PCI-DSS cardholder data in PostgreSQL with TLS.",
                embedding=v1,
            ),
            KnowledgeChunk(
                organization_id=org.id,
                project_id=project.id,
                resource_type="architecture",
                content="Service: Telemetry Batch Worker. Processes static image thumbnails cleanly.",
                embedding=v2,
            ),
        ]
    )
    db.commit()

    results = search_knowledge(db, org.id, "PCI cardholder tokenization PostgreSQL")
    assert len(results) == 2
    assert "Tokenization Vault" in results[0]["content"]
    assert results[0]["similarity"] > results[1]["similarity"]


@pytest.mark.asyncio
async def test_circuit_breaker_tracks_failures_and_trips_open(db, monkeypatch):
    circuit_breaker_instance.provider_failures.clear()
    circuit_breaker_instance.provider_states.clear()

    class _FailingProvider(JSONHttpProvider):
        provider_name = "cb-test-provider"
        retry_backoff_seconds = 0.0

        async def _request(self, body, stream_queue=None):
            raise RuntimeError("503 service unavailable")

    monkeypatch.setattr("app.services.llm.ProviderResolver.resolve", lambda self, **kwargs: _FailingProvider())
    monkeypatch.setattr(settings, "provider_fallback", True)
    for _ in range(3):
        out, meta = await generate_or_fallback(
            db=db,
            task_name="guide_project_query",
            brief="Check status",
            response_model=GuideResponse,
            is_demo=False,
        )
        assert isinstance(out, GuideResponse)
        assert meta["execution_mode"] == "deterministic_fallback"
    assert circuit_breaker_instance.get_state("cb-test-provider") == ProviderState.OPEN
    circuit_breaker_instance.provider_failures.clear()
    circuit_breaker_instance.provider_states.clear()


def test_prompt_refinery_approval_gate_rollback_and_admin_writes(db, monkeypatch):
    # 1. Prompt refinery extracts hard constraints
    refined = Tier0PromptRefinery.refine_brief(
        "Hello team,\nWe need a PCI-DSS payment gateway with 99.9% high availability and <100ms low latency.\nThanks!"
    )
    assert "PCI-DSS" in refined["hard_constraints"]
    assert "High Availability" in refined["hard_constraints"]
    assert "Hello team" not in refined["refined_summary"]

    # 2. Admin write endpoints (PATCH + DELETE /admin/organizations/{org_id}) + Guardian ApprovalGate
    admin_org = Organization(name="Platform Owner Org", subscription_tier=SubscriptionTier.ENTERPRISE)
    target_org = Organization(name="Target Tenant Org", subscription_tier=SubscriptionTier.STARTER)
    db.add_all([admin_org, target_org])
    db.flush()

    admin_user = User(
        organization_id=admin_org.id,
        email="root@metis-admin.test",
        full_name="Platform Root",
        role=UserRole.ADMIN,
        hashed_password=hash_password("StrongPass123!"),
    )
    tenant_user = User(
        organization_id=target_org.id,
        email="member@target.test",
        full_name="Tenant User",
        role=UserRole.ADMIN,
        hashed_password=hash_password("StrongPass123!"),
    )
    project = Project(
        organization_id=target_org.id,
        name="Approval Gate Project",
        source_text="AWS ECS",
        frameworks=["aws"],
    )
    db.add_all([admin_user, tenant_user, project])
    db.flush()
    db.add(GuardianSettings(organization_id=target_org.id, require_approval=True, frequency="daily", run_time="02:00"))
    db.commit()

    monkeypatch.setattr(settings, "platform_admin_emails", [admin_user.email])
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: admin_user
    client = TestClient(app)

    patch_res = client.patch(
        f"/admin/organizations/{target_org.id}",
        json={"tier": "team", "max_users": 42, "is_active": False},
    )
    assert patch_res.status_code == 200
    patch_body = patch_res.json()
    assert patch_body["subscription_tier"] == "team"
    assert patch_body["max_users"] == 42
    assert patch_body["is_active"] is False

    # Guardian queues approval instead of opening PR when require_approval=True
    pr_calls = []
    monkeypatch.setattr("app.services.guardian_orchestrator.git_integration.create_pr", lambda **kw: pr_calls.append(kw))
    monkeypatch.setattr(
        "app.services.guardian_orchestrator.get_cloud_diff",
        lambda *a, **kw: {"added": {"aws_s3_bucket": [{"id": "new-bucket"}]}, "removed": {}, "modified": {}},
    )
    approval_gate.approvals.clear()
    orch = GuardianOrchestrator(db)
    orch._run_for_project(project)
    assert len(pr_calls) == 0
    assert len(approval_gate.approvals) == 1

    # RollbackEngine delta recovery + ArtifactService wiring
    prev_hcl = 'resource "aws_vpc" "main" {\n  cidr_block = "10.0.0.0/16"\n}\n'
    new_hcl = prev_hcl + 'resource "aws_s3_bucket" "extra" {\n  bucket = "extra"\n}\n'
    plan = RollbackEngine.generate_recovery_plan(new_hcl, previous_tf_code=prev_hcl)
    assert plan["added_resources"] == ["aws_s3_bucket.extra"]
    assert 'terraform destroy -auto-approve -input=false -target="aws_s3_bucket.extra"' in plan["rollback_sh"]

    wf_run = WorkflowRun(project_id=project.id, status="completed")
    db.add(wf_run)
    db.commit()
    arts = ArtifactService(db).generate_all(
        workflow_run=wf_run,
        project_name=project.name,
        payload={
            "requirements": {"functional_requirements": ["F1"], "non_functional_requirements": [], "constraints": [], "assumptions": [], "stakeholders": []},
            "architecture": {"services": [{"name": "API", "responsibility": "Serve"}], "datastores": [], "apis": [], "deployment_model": "cloud", "scaling_strategy": "auto"},
            "risks": {"risks": []},
            "compliance": {"frameworks": []},
            "delivery": {"epics": [], "stories": [], "tasks": []},
        },
        terraform_code_override=new_hcl,
    )
    assert any(a.artifact_type == "rollback_tf" for a in arts)
    assert any(a.artifact_type == "rollback_sh" for a in arts)

    del_res = client.delete(f"/admin/organizations/{target_org.id}")
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True
    assert db.get(Organization, target_org.id) is None
    assert db.scalar(select(AuditEvent).where(AuditEvent.action == "admin.organization.deleted")) is not None

    app.dependency_overrides.clear()
