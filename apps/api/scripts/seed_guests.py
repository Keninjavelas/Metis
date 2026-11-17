import json
import os
from datetime import UTC, datetime
from pathlib import Path

from app.db.session import SessionLocal, init_db
from app.models.entities import (
    AgentOutput,
    Organization,
    Project,
    SubscriptionTier,
    User,
    UserRole,
    WorkflowRun,
)
from app.schemas.domain import (
    ArchitectureOutput,
    ComplianceOutput,
    DeliveryPlanOutput,
    RequirementsExtraction,
    RiskItem,
    RiskOutput,
)
from app.services.artifacts import ArtifactService, build_payload
from app.services.auth import hash_password

GUESTS = [
    {
        "name": "Guest Org",
        "tier": SubscriptionTier.ENTERPRISE,
        "email": "guest@metis.local",
        "user_name": "Guest User",
        "projects": [
            ("FinTech Payment Gateway", "PCI-conscious payments platform with ledger and fraud screening.", "fintech_01"),
            ("Healthcare Analytics", "HIPAA-scoped analytics platform for clinical and claims data.", "healthcare_01"),
            ("SaaS Analytics Platform", "Multi-tenant product analytics with usage metering.", "analytics_01"),
            ("Multi-region Data Platform", "Active-active data platform with regional failover.", "analytics_01"),
            ("E-Commerce", "Event-driven storefront and order fulfilment platform.", "fintech_01"),
        ],
    }
]

AGENT_FILE_MAP = {
    "reqs": "requirements",
    "arch": "architecture",
    "comp": "compliance",
    "delivery": "delivery",
    "risk": "risks",
}


def _golden_outputs_dir() -> Path:
    candidates = [
        Path(__file__).resolve().parents[3] / "docs" / "golden_outputs",
        Path(__file__).resolve().parents[1] / "data" / "golden_outputs",
    ]
    for candidate in candidates:
        if candidate.is_dir():
            return candidate
    return candidates[0]


def _load_golden_bundle(golden_dir: Path, prefix: str) -> dict[str, dict]:
    bundle: dict[str, dict] = {}
    for file_prefix, agent_name in AGENT_FILE_MAP.items():
        path = golden_dir / f"{prefix}_{file_prefix}.json"
        if not path.exists():
            continue
        with path.open(encoding="utf-8") as handle:
            bundle[agent_name] = json.load(handle)

    if "risks" in bundle:
        normalized = []
        for index, risk in enumerate(bundle["risks"].get("risks", []), start=1):
            item = dict(risk)
            item.setdefault("id", f"RSK-{index}")
            item.setdefault("category", "security")
            item.setdefault("mitigation", "Review and mitigate before launch.")
            item.setdefault("impact", "")
            item.setdefault("likelihood", "medium")
            normalized.append(item)
        bundle["risks"]["risks"] = normalized

    return bundle


def _generate_artifacts(db, run: WorkflowRun, project: Project, bundle: dict[str, dict]) -> None:
    if run.artifacts:
        return

    requirements = RequirementsExtraction(**(bundle.get("requirements") or {}))
    architecture = ArchitectureOutput(**(bundle.get("architecture") or {}))
    risks = RiskOutput(
        risks=[RiskItem(**risk) for risk in (bundle.get("risks") or {}).get("risks", [])],
        technical_debt=(bundle.get("risks") or {}).get("technical_debt", ""),
        executive_summary=(bundle.get("risks") or {}).get("executive_summary", ""),
    )
    compliance = ComplianceOutput(**(bundle.get("compliance") or {}))
    delivery = DeliveryPlanOutput(**(bundle.get("delivery") or {}))

    ArtifactService(db).generate_all(
        workflow_run=run,
        project_name=project.name,
        payload=build_payload(requirements, architecture, risks, compliance, delivery),
    )


def seed_guests() -> None:
    from app.core.config import settings

    if settings.app_env == "production" and os.getenv("SEED_DEMO_DATA", "").lower() not in {
        "1",
        "true",
        "yes",
    }:
        print("Skipping demo seed: APP_ENV=production (set SEED_DEMO_DATA=true to override).")
        return

    golden_dir = _golden_outputs_dir()
    init_db()
    db = SessionLocal()

    try:
        print(f"Seeding guest organizations from {golden_dir} ...")

        for guest in GUESTS:
            org = db.query(Organization).filter(Organization.name == guest["name"]).first()
            if not org:
                org = Organization(
                    name=guest["name"], subscription_tier=guest["tier"], is_seeded=True
                )
                db.add(org)
                db.commit()
                db.refresh(org)
                print(f"Created Org: {org.name}")
            elif not org.is_seeded:
                org.is_seeded = True
                db.commit()
                print(f"Marked seeded Org: {org.name}")

            user = db.query(User).filter(User.email == guest["email"]).first()
            if not user:
                user = User(
                    email=guest["email"],
                    full_name=guest["user_name"],
                    hashed_password=hash_password("metis-guest"),
                    organization_id=org.id,
                    role=UserRole.ADMIN,
                    email_verified=True,
                )
                db.add(user)
                db.commit()
                print(f"Created User: {user.email}")

            for project_name, description, prefix in guest["projects"]:
                project = (
                    db.query(Project)
                    .filter(Project.organization_id == org.id, Project.name == project_name)
                    .first()
                )
                if not project:
                    project = Project(
                        organization_id=org.id,
                        name=project_name,
                        description=description,
                        source_text=f"Requirements for {project_name}.",
                        frameworks=["PCI DSS", "SOC2"],
                    )
                    db.add(project)
                    db.commit()
                    db.refresh(project)
                    print(f"  Created Project: {project_name}")

                run = (
                    db.query(WorkflowRun)
                    .filter(WorkflowRun.project_id == project.id)
                    .order_by(WorkflowRun.started_at.desc())
                    .first()
                )
                if not run:
                    run = WorkflowRun(
                        project_id=project.id,
                        status="completed",
                        completed_at=datetime.now(UTC),
                        summary=f"Pre-computed reference architecture for {project_name}.",
                        health_score=85,
                        security_score=90,
                        scalability_score=80,
                        reliability_score=85,
                        cost_efficiency_score=80,
                        maintainability_score=85,
                        estimated_monthly_cost=1500,
                        estimated_annual_cost=18000,
                    )
                    db.add(run)
                    db.commit()
                    db.refresh(run)

                bundle = _load_golden_bundle(golden_dir, prefix)
                existing = {output.agent_name for output in run.agent_outputs}
                added = 0
                for agent_name, payload in bundle.items():
                    if agent_name in existing:
                        continue
                    db.add(
                        AgentOutput(
                            workflow_run_id=run.id,
                            agent_name=agent_name,
                            json_output=payload,
                        )
                    )
                    added += 1
                if added:
                    db.commit()
                    print(f"    Added {added} agent outputs to {project_name}")

                try:
                    _generate_artifacts(db, run, project, bundle)
                except Exception as exc:  # noqa: BLE001 - seeding must not abort the demo
                    db.rollback()
                    print(f"    WARNING: artifact generation failed for {project_name}: {exc}")
    finally:
        db.close()


if __name__ == "__main__":
    seed_guests()
