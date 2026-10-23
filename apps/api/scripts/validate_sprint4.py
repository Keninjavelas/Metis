import asyncio
import os
import sys
from datetime import datetime, UTC

from fastapi.testclient import TestClient
from sqlalchemy import select

# Ensure the app module can be imported
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.main import app
from app.db.session import SessionLocal, init_db
from app.models.entities import User, Identity, Organization, Project, WorkflowRun, ArchitectureReview, ReviewStatus, KnowledgeChunk, UserRole
from app.api.routes.oauth import _handle_oauth_login
from fastapi import Request

# 1. Initialize DB
init_db()

client = TestClient(app)

def run_validation():
    print("\n--- SPRINT 4 VALIDATION ---")
    db = SessionLocal()
    
    # Clean DB for fresh test
    db.query(KnowledgeChunk).delete()
    db.query(ArchitectureReview).delete()
    db.query(WorkflowRun).delete()
    db.query(Project).delete()
    db.query(Identity).delete()
    db.query(User).delete()
    db.query(Organization).delete()
    db.commit()

    print("\n1. DEMONSTRATING ACCOUNT LINKING & OAUTH")
    
    # User signs up with email
    signup_res = client.post("/auth/signup", json={
        "full_name": "Test User",
        "email": "test@company.com",
        "password": "SecurePassword123!"
    })
    if signup_res.status_code != 201:
        print(f"Signup failed: {signup_res.json()}")
    assert signup_res.status_code == 201
    user_id = signup_res.json()["user"]["id"]
    org_id = signup_res.json()["user"]["organization_id"]
    
    # Make user ADMIN and Org ENTERPRISE to allow project/workflow creation and governance
    u = db.query(User).filter(User.id == user_id).first()
    u.role = UserRole.ADMIN
    
    from app.models.entities import SubscriptionTier
    org = db.query(Organization).filter(Organization.id == org_id).first()
    org.subscription_tier = SubscriptionTier.ENTERPRISE
    
    db.commit()
    
    print("✅ Created base user via Email/Password signup")
    
    # Mock request object for OAuth
    class MockRequest:
        pass
        
    # Simulate Google Login
    res = _handle_oauth_login(
        db=db,
        provider="google",
        provider_user_id="google-sub-123",
        email="test@company.com",
        name="Test User Google",
        request=MockRequest()
    )
    
    # Simulate GitHub Login
    res2 = _handle_oauth_login(
        db=db,
        provider="github",
        provider_user_id="github-id-456",
        email="test@company.com",
        name="Test User GitHub",
        request=MockRequest()
    )
    
    # Verify Identity Model
    user = db.query(User).filter(User.email == "test@company.com").first()
    identities = db.query(Identity).filter(Identity.user_id == user.id).all()
    print(f"✅ User identities linked: {[i.provider for i in identities]}")
    assert len(identities) == 2
    assert "google" in [i.provider for i in identities]
    assert "github" in [i.provider for i in identities]

    print("\n2. DEMONSTRATING PROJECT CREATION & KNOWLEDGE INGESTION")
    
    # Create projects and run workflows
    token = signup_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    
    projects_data = [
        {"name": "Payment Gateway", "description": "PCI DSS compliant payment processing"},
        {"name": "Patient Portal", "description": "HIPAA compliant healthcare application"},
        {"name": "Analytics Platform", "description": "Multi-tenant SaaS analytics"}
    ]
    
    for pd in projects_data:
        # Create Project
        res = client.post(f"/projects", data={
            "name": pd["name"],
            "description": pd["description"],
            "requirements_text": pd["description"]
        }, headers=headers)
        if res.status_code != 200 and res.status_code != 201:
            print(f"Project creation failed: {res.json()}")
        proj_id = res.json()["id"]
        
        # Run Workflow synchronously to generate agent outputs
        run_res = client.post(f"/workflow-runs", json={"project_id": proj_id, "execution_mode": "sync"}, headers=headers)
        if run_res.status_code != 201:
            print(f"Workflow Run creation failed: {run_res.json()}")
        run_id = run_res.json()["id"]
        
        # Create Review
        rev_res = client.post(f"/reviews", json={"project_id": proj_id, "workflow_run_id": run_id}, headers=headers)
        if rev_res.status_code != 201:
            print(f"Review creation failed: {rev_res.json()}")
        rev_id = rev_res.json()["id"]
        
        # Submit Review
        client.post(f"/reviews/{rev_id}/submit", json={"reviewer_id": user_id}, headers=headers)
        
        # Approve Review (Triggers Ingestion!)
        dec_res = client.post(f"/reviews/{rev_id}/decide", json={
            "decision": "approve",
            "body": "Looks good"
        }, headers=headers)
        assert dec_res.status_code == 200
        
        print(f"✅ Approved Architecture Review for: {pd['name']}")

    # Wait a tiny bit for background tasks (though TestClient runs them synchronously by default if we don't use real celery!)
    # Actually, Starlette's TestClient runs background tasks immediately after the response is sent.
    
    chunks_count = db.query(KnowledgeChunk).count()
    print(f"✅ Knowledge Ingestion Complete. Total vectorized chunks in database: {chunks_count}")
    assert chunks_count > 0
    
    print("\n3. DEMONSTRATING SEMANTIC SEARCH & TENANT ISOLATION")
    
    queries = ["PCI DSS", "HIPAA", "Multi Tenant Analytics"]
    
    for q in queries:
        s_res = client.post("/search/knowledge", json={"query": q, "top_k": 3}, headers=headers)
        results = s_res.json()["results"]
        print(f"\n🔍 Query: '{q}'")
        for i, r in enumerate(results):
            print(f"  {i+1}. Score: {r['similarity']:.2f} | Type: {r['resource_type']} | Content snippet: {r['content'][:60].replace(chr(10), ' ')}...")

    # Tenant Isolation Test
    print("\n--- TENANT ISOLATION ---")
    org2 = Organization(name="Evil Corp")
    db.add(org2)
    db.flush()
    user2 = User(email="evil@corp.com", full_name="Evil Admin", organization_id=org2.id, is_active=True)
    db.add(user2)
    db.commit()
    
    from app.services.auth import issue_session_token
    token2 = issue_session_token(
        db,
        user=user2,
        ip_address="127.0.0.1",
        user_agent="validate_sprint4",
    )
    
    s_res2 = client.post("/search/knowledge", json={"query": "PCI DSS", "top_k": 3}, headers={"Authorization": f"Bearer {token2}"})
    results2 = s_res2.json()["results"]
    print(f"✅ Tenant 2 search for 'PCI DSS' returned {len(results2)} chunks.")
    assert len(results2) == 0

    print("\n--- VALIDATION COMPLETE ---")

if __name__ == "__main__":
    run_validation()
