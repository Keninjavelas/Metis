from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest
from sqlalchemy import select

from app.core.config import settings
from app.models.baseline import BaselineSnapshot
from app.models.entities import Project, ProviderConfiguration
from app.schemas.domain import (
    CloudCostEstimate,
    CostBreakdown,
    CostModelingOutput,
    GuideResponse,
    RequirementsExtraction,
)
from app.services.guardian_orchestrator import GuardianOrchestrator, _resolve_cloud_provider
from app.services.llm import (
    AnthropicProvider,
    DeterministicProvider,
    GeminiProvider,
    OllamaProvider,
    OpenAIProvider,
    ProviderResolver,
)
from app.services.terraform_remediation import remediation_engine
from app.services.terraform_validator import validator as terraform_validator
from app.workflows.orchestrator import execute_workflow


@pytest.mark.asyncio
async def test_boardroom_is_persisted_and_injected_into_downstream_stages(db, org):
    project = Project(
        name="Causal Boardroom Test",
        source_text="Build a PCI-compliant payments ledger with 99.95% uptime.",
        frameworks=["PCI DSS", "SOC2"],
        organization_id=org.id,
    )
    db.add(project)
    db.commit()

    captured_contexts: dict[str, dict] = {}
    observed_order: list[str] = []

    from app.services import llm as llm_module

    real_generate = llm_module.generate_or_fallback

    async def spy_generate(*args, **kwargs):
        task_name = kwargs.get("task_name")
        if task_name:
            observed_order.append(task_name)
            captured_contexts[task_name] = kwargs.get("context") or {}
        return await real_generate(*args, **kwargs)

    with patch("app.workflows.orchestrator.generate_or_fallback", side_effect=spy_generate):
        run = await execute_workflow(db=db, project=project, organization_id=org.id, stream_queue=None)

    assert run.status == "completed"
    # Risks must execute BEFORE threat_modeling so threat_modeling receives populated risks
    assert observed_order.index("risks") < observed_order.index("threat_modeling")
    assert captured_contexts["threat_modeling"].get("risks", {}).get("risks")

    # Boardroom debate must be persisted as an AgentOutput even without SSE stream_queue
    outputs_by_name = {o.agent_name: o.json_output for o in run.agent_outputs}
    assert "boardroom_debate" in outputs_by_name
    debate = outputs_by_name["boardroom_debate"]
    assert debate.get("chairperson_synthesis")
    assert debate.get("constraints")
    assert {"architect", "security", "finops"}.issubset(set(debate.get("transcript", {}).keys()))

    # Boardroom debate must be injected into architecture, adrs, and delivery
    for stage in ("architecture", "adrs", "delivery"):
        assert captured_contexts[stage].get("boardroom_debate", {}).get("constraints") == debate["constraints"]

    # Terraform remediation trace and BaselineSnapshot must also be persisted
    assert "terraform_remediation" in outputs_by_name
    assert outputs_by_name["terraform_remediation"]["valid"] is True
    baseline = db.scalar(select(BaselineSnapshot).where(BaselineSnapshot.project_id == project.id))
    assert baseline is not None
    assert baseline.cloud_provider == "aws"

    # Autonomous firm departmental sign-off ledger must be persisted in AgentOutput and run metadata
    assert "firm_signoffs" in outputs_by_name
    ledger = outputs_by_name["firm_signoffs"]
    assert ledger["engagement_name"] == project.name
    assert ledger["cloud_provider"] == "aws"
    assert ledger["overall_status"] in {"APPROVED", "CONDITIONAL"}
    departments = ledger["departments"]
    assert len(departments) == 4
    expected_departments = [
        ("Systems Architecture Practice", "Principal Systems Architect"),
        ("Security & Compliance Practice", "Lead Security Engineer"),
        ("FinOps & Cloud Economics Practice", "FinOps Director"),
        ("Platform & SRE Delivery Practice", "Platform & Guardian Lead"),
    ]
    for entry, (dept_name, persona) in zip(departments, expected_departments, strict=True):
        assert entry["department"] == dept_name
        assert entry["lead_persona"] == persona
        assert entry["status"] in {"APPROVED", "CONDITIONAL"}
        assert entry["deliverable_summary"]
        assert entry["key_metric"]
        assert entry["signed_at"]

    assert isinstance(run.execution_time_ms, dict)
    assert run.execution_time_ms.get("firm_signoffs") == ledger


@pytest.mark.asyncio
async def test_terraform_remediation_engine_repairs_broken_and_insecure_hcl():
    broken_insecure_hcl = """
resource "aws_security_group" "open_sg" {
  name        = "open_sg"
  description = var.missing_sg_desc

  ingress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_db_instance" "insecure_db" {
  allocated_storage = 20
  engine            = "postgres"
  instance_class    = "db.t3.micro"
  username          = "admin"
  password          = "SuperSecret123!"
  storage_encrypted = false
}
"""
    result = await remediation_engine.apply_remediation(broken_insecure_hcl, max_iterations=3)

    assert result["applied"] is True
    assert result["valid"] is True
    assert result["clean"] is True
    assert len(result["remediation_trace"]) >= 2
    first_pass = result["remediation_trace"][0]
    assert first_pass["iteration"] == 1
    assert first_pass["diagnostics"]["security_issues"]
    assert first_pass["diff"]

    re_validated = terraform_validator.validate(result["modified_code"], dry_run=False)
    assert re_validated["valid"] is True
    assert re_validated["security_warnings"] == []
    assert '0.0.0.0/0' not in result["modified_code"]
    assert 'SuperSecret123!' not in result["modified_code"]


@pytest.mark.asyncio
async def test_monte_carlo_uses_dynamic_cost_modeling_total(db, org):
    project = Project(
        name="Dynamic Monte Carlo Test",
        source_text="High-volume fintech analytics pipeline",
        frameworks=["SOC2"],
        organization_id=org.id,
    )
    db.add(project)
    db.commit()

    from app.services import llm as llm_module

    real_generate = llm_module.generate_or_fallback
    custom_monthly = 42000.0

    async def custom_cost_generate(*args, **kwargs):
        if kwargs.get("task_name") == "cost_modeling":
            return (
                CostModelingOutput(
                    estimates=[
                        CloudCostEstimate(
                            provider="AWS",
                            monthly_total=custom_monthly,
                            annual_total=custom_monthly * 12,
                            breakdown=CostBreakdown(
                                compute=25000.0,
                                storage=7000.0,
                                networking=4000.0,
                                managed_services=6000.0,
                            ),
                            cost_drivers=["EKS Cluster"],
                            optimization_opportunities=["Savings Plans"],
                        )
                    ],
                    growth_projections={"year_2": 60000.0},
                ),
                {"provider_name": "deterministic", "model_name": "test", "token_count": {"input": 0, "output": 0}},
            )
        return await real_generate(*args, **kwargs)

    with patch("app.workflows.orchestrator.generate_or_fallback", side_effect=custom_cost_generate):
        run = await execute_workflow(db=db, project=project, organization_id=org.id, stream_queue=None)

    outputs_by_name = {o.agent_name: o.json_output for o in run.agent_outputs}
    mc = outputs_by_name["cost_modeling"]["monte_carlo"]
    assert mc["base_monthly_usd"] == custom_monthly
    assert mc["num_simulations"] == 10000
    assert mc["p50_estimated_usd"] > 20000.0
    assert mc["p90_worst_case_usd"] >= mc["p50_estimated_usd"]
    assert mc["p99_spike_case_usd"] >= mc["p90_worst_case_usd"]
    assert run.cost_breakdown["monte_carlo"]["base_monthly_usd"] == custom_monthly


@pytest.mark.asyncio
async def test_guardian_compliance_framework_fallback_and_provider_routing(db, monkeypatch):
    # 1. Compliance framework strings should never be passed as cloud provider
    assert _resolve_cloud_provider(["PCI DSS", "SOC2"]) == "aws"
    assert _resolve_cloud_provider(["PCI DSS", "gcp"]) == "gcp"

    # 2. DeterministicProvider must support guardian_remediation without KeyError
    det = DeterministicProvider()
    res, _ = await det.generate_structured(
        task_name="guardian_remediation",
        brief="Fix drift",
        response_model=GuideResponse,
        context={},
    )
    assert isinstance(res, GuideResponse)
    assert "resource" in res.answer

    # 3. GuardianOrchestrator runs cleanly on a project with compliance frameworks
    mock_db = MagicMock()
    project = MagicMock()
    project.id = "proj-compliance"
    project.frameworks = ["PCI DSS", "SOC2"]
    mock_db.scalars.return_value.all.return_value = [project]

    captured_provider: dict[str, str] = {}

    def fake_diff(provider, credentials, project_id=None, baseline_snapshot=None):
        captured_provider["value"] = provider
        return {"added": {}, "removed": {}, "modified": {}}

    monkeypatch.setattr("app.services.guardian_orchestrator.get_cloud_diff", fake_diff)
    orchestrator = GuardianOrchestrator(mock_db)
    orchestrator.run_all_projects()
    assert captured_provider["value"] == "aws"

    # 4. ProviderResolver routes env settings and "openai-compatible"
    resolver = ProviderResolver(db)
    assert isinstance(resolver.resolve(provider_name="openai-compatible", api_key="sk-test"), OpenAIProvider)

    cfg = ProviderConfiguration(provider_type="byok", provider_name="openai-compatible", model_name="custom-gpt")
    db.add(cfg)
    db.commit()
    assert isinstance(resolver.resolve(), OpenAIProvider)

    db.delete(cfg)
    db.commit()

    monkeypatch.setattr(settings, "llm_provider", "anthropic")
    monkeypatch.setattr(settings, "anthropic_api_key", "sk-ant-test")
    assert isinstance(resolver.resolve(), AnthropicProvider)

    monkeypatch.setattr(settings, "llm_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "AIza-test")
    assert isinstance(resolver.resolve(), GeminiProvider)

    monkeypatch.setattr(settings, "llm_provider", "ollama")
    monkeypatch.setattr(settings, "ollama_base_url", "http://localhost:11434")
    assert isinstance(resolver.resolve(), OllamaProvider)
