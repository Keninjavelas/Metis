import json
import os
from datetime import UTC, datetime

from app.db.session import SessionLocal
from app.models.entities import Organization, User, UserRole, SubscriptionTier, Project, WorkflowRun, AgentOutput
from app.services.auth import hash_password

GUESTS = [
    {
        "name": "Guest Free Org",
        "tier": SubscriptionTier.STARTER,
        "email": "guest-free@metis.local",
        "user_name": "Guest Free",
        "projects": ["SaaS Analytics Platform"]
    },
    {
        "name": "Guest Pro Org",
        "tier": SubscriptionTier.PRO,
        "email": "guest-pro@metis.local",
        "user_name": "Guest Pro",
        "projects": ["FinTech Payment Gateway", "SaaS Analytics Platform"]
    },
    {
        "name": "Guest Team Org",
        "tier": SubscriptionTier.TEAM,
        "email": "guest-team@metis.local",
        "user_name": "Guest Team",
        "projects": ["FinTech Payment Gateway", "Healthcare Analytics", "SaaS Analytics Platform"]
    },
    {
        "name": "Guest Enterprise Org",
        "tier": SubscriptionTier.ENTERPRISE,
        "email": "guest-enterprise@metis.local",
        "user_name": "Guest Enterprise",
        "projects": ["FinTech Payment Gateway", "Healthcare Analytics", "Multi-region Data Platform", "E-Commerce"]
    }
]

def seed_guests():
    db = SessionLocal()
    
    print("Seeding Guest Organizations and Users...")
    
    for guest in GUESTS:
        # Check if org exists
        org = db.query(Organization).filter(Organization.name == guest["name"]).first()
        if not org:
            org = Organization(
                name=guest["name"],
                subscription_tier=guest["tier"]
            )
            db.add(org)
            db.commit()
            db.refresh(org)
            print(f"Created Org: {org.name}")
            
        # Check if user exists
        user = db.query(User).filter(User.email == guest["email"]).first()
        if not user:
            user = User(
                email=guest["email"],
                full_name=guest["user_name"],
                hashed_password=hash_password("metis-guest"), # Universal guest password
                organization_id=org.id,
                role=UserRole.ADMIN, # So they can explore everything
                email_verified=True
            )
            db.add(user)
            db.commit()
            print(f"Created User: {user.email}")
            
        # Seed Projects
        for proj_name in guest["projects"]:
            proj = db.query(Project).filter(Project.organization_id == org.id, Project.name == proj_name).first()
            if not proj:
                proj = Project(
                    organization_id=org.id,
                    name=proj_name,
                    description=f"Seeded demo project for {proj_name}",
                    source_text="Demo project prompt."
                )
                db.add(proj)
                db.commit()
                db.refresh(proj)
                
                # Mock a workflow run
                run = WorkflowRun(
                    project_id=proj.id,
                    status="completed",
                    completed_at=datetime.now(UTC),
                    health_score=85,
                    security_score=90,
                    scalability_score=80,
                    reliability_score=85,
                    cost_efficiency_score=80,
                    maintainability_score=85,
                    estimated_monthly_cost=1500,
                    estimated_annual_cost=18000
                )
                db.add(run)
                db.commit()
                db.refresh(run)
                
                # Load Golden Outputs
                PROJECT_GOLDEN_MAP = {
                    "FinTech Payment Gateway": "fintech-payments-1",
                    "SaaS Analytics Platform": "enterprise-saas-13",
                    "Healthcare Analytics": "healthcare-5",
                    "Multi-region Data Platform": "data-platforms-internal-systems-17",
                    "E-Commerce": "e-commerce-retail-9"
                }
                
                golden_id = PROJECT_GOLDEN_MAP.get(proj_name)
                if golden_id:
                    golden_dir = os.path.join(os.path.dirname(__file__), "..", "..", "..", "data", "golden_outputs", golden_id)
                    if os.path.exists(golden_dir):
                        for filename in os.listdir(golden_dir):
                            if filename.endswith(".json") and filename != "metadata.json":
                                agent_name = filename.split(".json")[0]
                                with open(os.path.join(golden_dir, filename), "r") as f:
                                    content = json.load(f)
                                    out = AgentOutput(
                                        workflow_run_id=run.id,
                                        agent_name=agent_name,
                                        json_output=content
                                    )
                                    db.add(out)
                        db.commit()
                
                print(f"  Created Project & Workflow with Golden Outputs: {proj_name}")

if __name__ == "__main__":
    seed_guests()
