from pathlib import Path

from fastapi.testclient import TestClient

from app.db.session import get_db
from app.main import app
from app.models.entities import Organization, Project, SubscriptionTier, User, UserFeedback, UserRole, WorkflowRun
from app.schemas.domain import ArchitectureOutput, RequirementsExtraction
from app.services.artifacts import ArtifactService, build_payload
from app.services.auth import hash_password
from app.services.cloud_pricing_catalog import estimate_architecture_cost
from app.services.feedback_moderator import FeedbackModerator
from app.services.llm import DeterministicProvider
from app.services.monte_carlo_cost import MonteCarloCostSimulator
from app.services.pattern_engine import (
    ConstraintSatisfactionEngine,
    evaluate_architecture_compliance,
    generate_stride_threats,
)
from app.services.terraform_generator import generator as terraform_generator
from app.services.terraform_validator import validator as terraform_validator
from app.services.what_if_cache import WhatIfCache


def test_multi_cloud_hcl_generation_and_validation(db, tmp_path):
    arch_azure = ArchitectureOutput(
        services=[{"name": "OpenBanking API", "responsibility": "PSD2 payment initiation"}],
        datastores=["PostgreSQL", "Redis"],
        apis=["FAPI Gateway"],
        infrastructure_provider="azure",
    )
    arch_gcp = ArchitectureOutput(
        services=[{"name": "Telemetry Core", "responsibility": "Analytics ingestion"}],
        datastores=["PostgreSQL", "Redis"],
        apis=["REST API"],
        infrastructure_provider="gcp",
    )
    arch_aws = ArchitectureOutput(
        services=[{"name": "Checkout API", "responsibility": "Order processing"}],
        datastores=["PostgreSQL", "Redis"],
        apis=["REST API"],
        infrastructure_provider="aws",
    )
    req = RequirementsExtraction(functional_requirements=["Multi-region API"])

    for prov, arch, marker in (
        ("aws", arch_aws, 'provider "aws"'),
        ("azure", arch_azure, "azurerm_resource_group"),
        ("gcp", arch_gcp, "google_cloud_run_v2_service"),
    ):
        hcl = terraform_generator.generate(arch, req, provider=prov)
        assert marker in hcl
        validation = terraform_validator.validate(hcl, dry_run=False)
        assert validation["valid"] is True, f"{prov} validation failed: {validation}"

    # Verify ArtifactService._write_terraform respects non-AWS provider
    org = Organization(name="MultiCloud Org", subscription_tier=SubscriptionTier.PRO)
    db.add(org)
    db.flush()
    project = Project(
        organization_id=org.id,
        name="GCP Core",
        description="GCP run",
        source_text="Deploy on GCP Cloud Run",
        frameworks=["SOC2"],
    )
    db.add(project)
    db.flush()
    run = WorkflowRun(project_id=project.id, status="completed")
    db.add(run)
    db.commit()

    payload = {
        "architecture": arch_gcp.model_dump(),
        "requirements": req.model_dump(),
    }
    svc = ArtifactService(db)
    tf_artifact = svc._write_terraform(Path(tmp_path), run, "gcp-core", payload)
    written = Path(tf_artifact.file_path).read_text(encoding="utf-8")
    assert 'provider "google"' in written
    assert "google_sql_database_instance" in written


def test_sku_cost_catalog_monte_carlo_stride_and_psd2_compliance():
    small_arch = {
        "services": [{"name": "Auth Service"}],
        "datastores": ["PostgreSQL"],
        "apis": ["OAuth2 FAPI Gateway"],
        "deployment_model": "Single-AZ dev",
        "infrastructure_provider": "aws",
    }
    large_arch = {
        "services": [
            {"name": "OAuth2 FAPI Gateway"},
            {"name": "SCA MFA Verifier"},
            {"name": "Consent Ledger"},
            {"name": "Audit Logger"},
            {"name": "WAF"},
        ],
        "datastores": ["PostgreSQL", "Redis"],
        "apis": ["Open Banking API"],
        "deployment_model": "Multi-AZ Cloud",
        "infrastructure_provider": "azure",
    }

    small_est = estimate_architecture_cost(small_arch, provider="aws")
    large_est = estimate_architecture_cost(large_arch, provider="azure")
    assert small_est["monthly_total"] < large_est["monthly_total"]
    assert small_est["monthly_total"] != 15000.0

    provider = DeterministicProvider()
    cost_out = provider._cost_modeling("Deploy Azure Open Banking PSD2 platform", {"architecture": large_arch})
    assert cost_out.estimates[0].provider == "Azure"
    assert cost_out.estimates[0].monthly_total == large_est["monthly_total"]

    mc = MonteCarloCostSimulator.run_simulation(
        large_est["monthly_total"],
        num_simulations=500,
        component_breakdown=large_est["monte_carlo_components"],
    )
    assert mc["model_mode"] == "component_weighted"
    assert mc["p50_estimated_usd"] <= mc["p90_worst_case_usd"] <= mc["p99_spike_case_usd"]

    threats = generate_stride_threats(large_arch, brief="PSD2 Open Banking")
    categories = {m for t in threats for m in t.mapping if m.startswith("STRIDE:")}
    assert len(categories) == 6
    assert any("Consent Ledger" in t.title or "OAuth2 FAPI Gateway" in t.title or "Open Banking API" in t.title for t in threats)

    compliance = evaluate_architecture_compliance(
        large_arch,
        frameworks_hint=["PSD2", "GDPR", "PCI DSS"],
        brief="PSD2 open banking EU payments",
    )
    names = {c.name for c in compliance}
    assert "PSD2" in names
    assert "GDPR" in names
    assert "PCI-DSS v4.0" in names
    psd2 = next(c for c in compliance if c.name == "PSD2")
    assert len(psd2.controls) >= 2


def test_what_if_cache_and_feedback_moderator_db_persistence(db):
    cache = WhatIfCache(redis_url="")
    miss = cache.get_cached_result(
        "proj-1",
        "run-1",
        "What if we adopt Aurora Serverless?",
        ["architecture", "cost_modeling"],
        project_source_text="Initial spec",
    )
    assert miss is None

    cache.cache_result(
        "proj-1",
        "run-1",
        "What if we adopt Aurora Serverless?",
        ["architecture", "cost_modeling"],
        {"recommendation": "recommended", "analysis": {"title": "Aurora", "answer": "Lower idle cost"}},
        project_source_text="Initial spec",
    )
    hit = cache.get_cached_result(
        "proj-1",
        "run-1",
        "  what if we adopt aurora serverless? ",
        ["cost_modeling", "architecture"],
        project_source_text="Initial spec",
    )
    assert hit is not None
    assert hit["cached"] is True

    # Requirement edit invalidates key
    stale = cache.get_cached_result(
        "proj-1",
        "run-1",
        "What if we adopt Aurora Serverless?",
        ["architecture", "cost_modeling"],
        project_source_text="Updated spec with new SLA",
    )
    assert stale is None

    # DB-backed FeedbackModerator weight persistence
    org = Organization(name="Feedback Org", subscription_tier=SubscriptionTier.PRO)
    db.add(org)
    db.flush()
    user = User(
        organization_id=org.id,
        email="fb@org.test",
        full_name="Feedback User",
        role=UserRole.ARCHITECT,
        hashed_password=hash_password("StrongPass123!"),
    )
    db.add(user)
    db.commit()

    mod = FeedbackModerator(db)
    mod.min_unique_users = 2
    res1 = mod.record_feedback(org.id, user.id, "PCI-DSS Segmentation", 5, "Payment gateway")
    assert res1["local_adjustment_applied"] is True
    assert db.query(UserFeedback).filter(UserFeedback.type == f"pattern_weights:{org.id}").count() == 1

    # Fresh engine instance loads persisted tenant weight from DB
    fresh_engine = ConstraintSatisfactionEngine()
    loaded = fresh_engine.load_persisted_weights(db, organization_id=org.id)
    assert loaded["pci_compliance"] > 0.95

    user2 = User(
        organization_id=org.id,
        email="fb2@org.test",
        full_name="Feedback User 2",
        role=UserRole.ARCHITECT,
        hashed_password=hash_password("StrongPass123!"),
    )
    db.add(user2)
    db.commit()
    mod.record_feedback(org.id, user2.id, "PCI-DSS Segmentation", 5, "Payment gateway")
    batch = mod.process_global_batch()
    assert batch["weights_adjusted"] >= 1


def test_topology_recalculate_endpoint_updates_cost_and_hcl(db):
    org = Organization(name="Canvas Org", subscription_tier=SubscriptionTier.PRO)
    db.add(org)
    db.flush()
    user = User(
        organization_id=org.id,
        email="architect@canvas.test",
        full_name="Canvas Architect",
        role=UserRole.ARCHITECT,
        hashed_password=hash_password("StrongPass123!"),
    )
    db.add(user)
    db.flush()
    project = Project(
        organization_id=org.id,
        name="Interactive Map",
        description="Canvas",
        source_text="Build on GCP Cloud Run",
        frameworks=["SOC2"],
    )
    db.add(project)
    db.flush()
    run = WorkflowRun(project_id=project.id, status="completed")
    db.add(run)
    db.commit()

    from app.api.deps import get_current_user

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: user
    try:
        with TestClient(app) as client:
            resp = client.post(
                f"/projects/{project.id}/topology/recalculate",
                json={
                    "provider": "gcp",
                    "nodes": [
                        {"id": "api-1", "label": "Edge Gateway", "type": "api", "isApi": True},
                        {"id": "svc-1", "label": "Billing Worker", "type": "service"},
                        {"id": "db-1", "label": "PostgreSQL", "type": "database", "isDatabase": True},
                    ],
                    "edges": [
                        {"id": "e1", "source": "api-1", "target": "svc-1", "label": "routes"},
                        {"id": "e2", "source": "svc-1", "target": "db-1", "label": "persists"},
                    ],
                },
            )
            assert resp.status_code == 200, resp.text
            data = resp.json()
            assert data["provider"] == "gcp"
            assert data["monthly_cost"] > 0
            assert "google_cloud_run_v2_service" in data["modified_code"]
            assert data["terraform_valid"] is True
    finally:
        app.dependency_overrides.clear()
