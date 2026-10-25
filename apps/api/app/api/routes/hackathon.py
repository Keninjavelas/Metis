from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import AgentOutput, Organization, Project, User, UserRole, WorkflowRun
from app.schemas.domain import (
    ADROutput,
    ArchitectureConnection,
    ArchitectureHealthScores,
    ArchitectureOutput,
    ArchitectureReviewOutput,
    CloudCostEstimate,
    ComplianceFrameworkOutput,
    ComplianceOutput,
    CostBreakdown,
    CostModelingOutput,
    DeliveryPlanOutput,
    DomainPattern,
    PatternSelectionOutput,
    RequirementsExtraction,
    RiskItem,
    RiskOutput,
    ThreatItem,
    ThreatModelOutput,
)
from app.services import entitlements
from app.services.artifacts import ArtifactService, build_payload

router = APIRouter(prefix="/api/hackathon", tags=["hackathon"])


def _next_version(db: Session, project_id: str) -> int:
    max_version = db.scalar(
        select(func.coalesce(func.max(WorkflowRun.version), 0)).where(
            WorkflowRun.project_id == project_id
        )
    )
    return int(max_version or 0) + 1


@router.post("/seed")
def seed_hackathon_project(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role not in {UserRole.ADMIN, UserRole.ARCHITECT}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires admin or architect role.",
        )
    org = db.get(Organization, current_user.organization_id)
    if org is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User is not associated with an organization.",
        )
    entitlements.check_project_limit(db, org)

    project = Project(
        organization_id=current_user.organization_id,
        name="Hackathon FinTech Payment System",
        description="Pre-seeded payment platform with compliance-aware service topology for rapid judging demos.",
        source_text=(
            "Design a PCI-conscious payment platform that supports card tokenization, fraud checks, "
            "event-driven order processing, and low-latency customer APIs."
        ),
        frameworks=["PCI DSS", "SOC2", "ISO 27001"],
        is_demo=False,
    )
    db.add(project)
    db.flush()
    entitlements.increment_usage(db, organization_id=org.id, metric="projects")

    workflow_run = WorkflowRun(
        project_id=project.id,
        version=_next_version(db, project.id),
        label="Hackathon Seed",
        status="completed",
        summary="Golden-output fintech architecture seeded for hackathon onboarding.",
        health_score=94,
        security_score=91,
        scalability_score=92,
        reliability_score=93,
        cost_efficiency_score=88,
        maintainability_score=90,
        estimated_monthly_cost=47.0,
        estimated_annual_cost=564.0,
        started_at=datetime.now(UTC),
        completed_at=datetime.now(UTC),
        provider_used="seeded",
        total_tokens={"input": 0, "output": 0},
        estimated_cost_usd={"total": 0, "currency": "USD"},
        execution_time_ms={"total": 1400, "stages": {"seed": 1400}},
    )
    db.add(workflow_run)
    db.flush()
    entitlements.increment_usage(db, organization_id=org.id, metric="workflow_runs")

    requirements = RequirementsExtraction(
        functional_requirements=[
            "Accept and authorize card payments",
            "Run fraud screening before settlement",
            "Emit order and settlement events asynchronously",
        ],
        non_functional_requirements=[
            "P99 API latency under 200ms",
            "Zero downtime deploys",
            "Regional failover for critical payment APIs",
        ],
        constraints=["PCI DSS scoped network segments", "Managed services preferred for speed"],
        assumptions=["AWS is the primary cloud provider", "Initial traffic peaks at 5k RPS"],
        stakeholders=["Payments", "Security", "FinOps", "Platform Engineering"],
    )
    patterns = PatternSelectionOutput(
        patterns=[
            DomainPattern(
                name="Event-Driven Payments Core",
                description="Microservices with async settlement and ledger updates.",
                required_components=["API Gateway", "Payment Service", "Ledger DB", "Event Bus"],
            )
        ],
        reasoning="Balances PCI isolation, fast iteration, and operational simplicity for a hackathon team.",
    )
    architecture = ArchitectureOutput(
        services=[
            {"name": "API Gateway", "responsibility": "Ingress for merchant checkout requests"},
            {"name": "Payment Service", "responsibility": "Authorization, idempotency, and orchestration"},
            {"name": "Fraud Service", "responsibility": "Risk scoring and challenge workflows"},
            {"name": "Settlement Worker", "responsibility": "Async settlement and event publishing"},
        ],
        datastores=[
            {"name": "Aurora PostgreSQL", "purpose": "Ledger and transactional metadata"},
            {"name": "Redis", "purpose": "Idempotency keys and rate limiting"},
        ],
        apis=[
            {"name": "Merchant Checkout API", "protocol": "HTTPS", "description": "External payment submission"},
        ],
        connections=[
            ArchitectureConnection(source="Merchant Checkout API", target="API Gateway", label="HTTPS"),
            ArchitectureConnection(source="API Gateway", target="Payment Service", label="routes"),
            ArchitectureConnection(source="Payment Service", target="Fraud Service", label="risk score"),
            ArchitectureConnection(source="Payment Service", target="Aurora PostgreSQL", label="ledger writes"),
            ArchitectureConnection(source="Payment Service", target="Redis", label="idempotency"),
            ArchitectureConnection(source="Payment Service", target="Settlement Worker", label="settlement events"),
            ArchitectureConnection(source="Settlement Worker", target="Aurora PostgreSQL", label="ledger updates"),
        ],
        deployment_model="microservices",
        scaling_strategy="Autoscale stateless services and queue-backed workers independently",
        infrastructure_provider="aws",
    )
    review = ArchitectureReviewOutput(
        scores=ArchitectureHealthScores(
            health=94,
            security=91,
            scalability=92,
            reliability=93,
            cost_efficiency=88,
            maintainability=90,
        ),
        key_risks=[
            RiskItem(
                title="Fraud model drift",
                category="security",
                severity="high",
                impact="False negatives on new attack patterns",
                likelihood="medium",
                mitigation="Shadow-score transactions and retrain weekly",
            )
        ],
        recommended_improvements=["Introduce active-active read replicas for reporting workloads"],
        executive_summary="A strong default for demos and early production pilots.",
    )
    risks = RiskOutput(
        risks=[
            RiskItem(
                title="Webhook replay abuse",
                category="security",
                severity="high",
                impact="Duplicate settlement attempts",
                likelihood="medium",
                mitigation="Use signed payloads and idempotency keys",
            ),
            RiskItem(
                title="Cold-start latency on workers",
                category="reliability",
                severity="medium",
                impact="Settlement delay spikes",
                likelihood="medium",
                mitigation="Keep queue consumers warm during business hours",
            ),
        ],
        technical_debt="Operational dashboards remain lightweight for demo speed.",
        executive_summary="Primary risks are controllable with managed guardrails.",
    )
    compliance = ComplianceOutput(
        frameworks=[
            ComplianceFrameworkOutput(
                name="PCI DSS",
                controls=["Network segmentation", "Encryption in transit", "Audit logging"],
                gaps=["Quarterly access review automation"],
                recommendations=["Add automated privileged-access evidence collection"],
            )
        ]
    )
    delivery = DeliveryPlanOutput(
        epics=["Merchant checkout", "Fraud operations", "Settlement and ledger automation"],
        stories=["As a merchant, I can submit a payment intent", "As ops, I can inspect flagged transactions"],
        tasks=["Provision gateway", "Deploy payment service", "Wire queue consumers", "Create dashboards"],
    )
    cost_modeling = CostModelingOutput(
        estimates=[
            CloudCostEstimate(
                provider="AWS",
                monthly_total=47.0,
                annual_total=564.0,
                breakdown=CostBreakdown(compute=18, storage=8, networking=6, managed_services=15),
                cost_drivers=["Aurora serverless compute", "Managed queue throughput"],
                optimization_opportunities=["Use Graviton workers", "Consolidate read replicas after launch"],
            )
        ],
        growth_projections={"year_1_peak_multiplier": 2.2},
    )
    threat_model = ThreatModelOutput(
        threat_inventory=[
            ThreatItem(
                title="Credential stuffing on checkout",
                description="Attackers attempt payment abuse using stolen identities.",
                likelihood="medium",
                impact="high",
                severity="high",
                detection_strategy="Rate-limit anomalies and device fingerprinting",
                mitigation_strategy="Adaptive step-up verification",
                ownership="Security",
                mapping=["OWASP A07", "STRIDE Spoofing"],
            )
        ]
    )
    adr = ADROutput(
        decision="Adopt event-driven settlement with managed queues",
        context="Settlement throughput and retries should not block synchronous checkout.",
        alternatives_considered=["Synchronous ledger writes", "Batch settlement jobs"],
        pros=["Lower checkout latency", "Operational isolation"],
        cons=["Requires queue observability"],
        rejected_alternatives=["Nightly batch settlement"],
        final_recommendation="Use queue-backed workers with idempotent settlement handlers.",
        expected_consequences=["Simpler scale-out during demo spikes"],
    )

    workflow_run.cost_breakdown = {
        estimate.provider: estimate.model_dump() for estimate in cost_modeling.estimates
    }
    workflow_run.threat_model = threat_model.model_dump()
    workflow_run.adrs = [adr.model_dump()]

    outputs = {
        "requirements": requirements,
        "pattern_selection": patterns,
        "architecture": architecture,
        "review": review,
        "cost_modeling": cost_modeling,
        "threat_modeling": threat_model,
        "adrs": adr,
        "risks": risks,
        "compliance": compliance,
        "delivery": delivery,
    }
    for name, model in outputs.items():
        db.add(
            AgentOutput(
                workflow_run_id=workflow_run.id,
                agent_name=name,
                json_output=model.model_dump(),
            )
        )
    db.commit()
    db.refresh(workflow_run)

    artifact_service = ArtifactService(db)
    artifact_service.generate_all(
        workflow_run=workflow_run,
        project_name=project.name,
        payload=build_payload(requirements, architecture, risks, compliance, delivery),
    )
    db.refresh(workflow_run)

    return {
        "project_id": project.id,
        "run_id": workflow_run.id,
        "hackathon_mode": True,
    }
