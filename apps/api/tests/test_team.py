import uuid
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import SubscriptionTier, User, UserRole


def create_test_user(db, org, role=UserRole.ADMIN):
    unique_email = f"user_{uuid.uuid4().hex[:8]}@test.com"
    user = User(
        email=unique_email,
        full_name="Test User",
        role=role,
        organization_id=org.id,
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def test_get_team_members(db, org):
    admin = create_test_user(db, org, UserRole.ADMIN)
    app.dependency_overrides[get_current_user] = lambda: admin
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    response = client.get("/api/team/members")
    assert response.status_code == 200
    data = response.json()
    assert "members" in data
    assert data["seats_used"] >= 1

    app.dependency_overrides.clear()


def test_invite_team_member_success(db, org):
    org.subscription_tier = SubscriptionTier.PRO
    db.commit()
    admin = create_test_user(db, org, UserRole.ADMIN)
    app.dependency_overrides[get_current_user] = lambda: admin
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    target_email = f"invited_{uuid.uuid4().hex[:6]}@test.com"
    payload = {
        "email": target_email,
        "role": "member",
        "full_name": "New Developer",
    }
    response = client.post("/api/team/invite", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["user"]["email"] == target_email
    assert data["user"]["status"] == "Pending"
    assert "invite_url" in data

    app.dependency_overrides.clear()


def test_invite_team_member_forbidden_for_non_admin(db, org):
    viewer = create_test_user(db, org, UserRole.VIEWER)
    app.dependency_overrides[get_current_user] = lambda: viewer
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    target_email = f"unauth_{uuid.uuid4().hex[:6]}@test.com"
    payload = {
        "email": target_email,
        "role": "member",
    }
    response = client.post("/api/team/invite", json=payload)
    assert response.status_code == 403

    app.dependency_overrides.clear()


def test_remove_team_member(db, org):
    admin = create_test_user(db, org, UserRole.ADMIN)
    viewer = create_test_user(db, org, UserRole.VIEWER)
    app.dependency_overrides[get_current_user] = lambda: admin
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)

    response = client.delete(f"/api/team/{viewer.id}")
    assert response.status_code == 200
    assert "removed" in response.json()["message"].lower()

    app.dependency_overrides.clear()
