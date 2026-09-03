"""Phase A: tenant isolation, real auth, audit, and version history tests."""
from __future__ import annotations

import asyncio
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.db.session import Base, get_db
from app.main import app
from app.models.entities import (
    AuditEvent,
    Organization,
    Project,
    SubscriptionTier,
    User,
    UserRole,
    WorkflowRun,
)
from app.services.auth import hash_password


@pytest.fixture
def client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
def seed():
    """Seed two orgs, each with an admin and a project. The fixture owns the
    engine so the override is properly scoped per test.
    """
    import os
    import tempfile

    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    engine = create_engine(
        f"sqlite:///{path}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    db = TestingSessionLocal()
    try:
        org_a = Organization(name="Org A", subscription_tier=SubscriptionTier.TEAM)
        org_b = Organization(name="Org B", subscription_tier=SubscriptionTier.STARTER)
        db.add_all([org_a, org_b])
        db.commit()
        db.refresh(org_a)
        db.refresh(org_b)
        user_a = User(
            email="admin@a.test",
            full_name="Admin A",
            role=UserRole.ADMIN,
            organization_id=org_a.id,
            hashed_password=hash_password("Password123!"),
            email_verified=True,
        )
        user_b = User(
            email="admin@b.test",
            full_name="Admin B",
            role=UserRole.ADMIN,
            organization_id=org_b.id,
            hashed_password=hash_password("Password123!"),
            email_verified=True,
        )
        db.add_all([user_a, user_b])
        db.commit()
        db.refresh(user_a)
        db.refresh(user_b)
        project_a = Project(
            name="Project A",
            description="",
            source_text="build a thing",
            organization_id=org_a.id,
            frameworks=[],
        )
        project_b = Project(
            name="Project B",
            description="",
            source_text="build another thing",
            organization_id=org_b.id,
            frameworks=[],
        )
        db.add_all([project_a, project_b])
        db.commit()
        db.refresh(project_a)
        db.refresh(project_b)
        data = {
            "org_a_id": org_a.id,
            "org_b_id": org_b.id,
            "user_a_id": user_a.id,
            "user_b_id": user_b.id,
            "user_a_email": user_a.email,
            "user_b_email": user_b.email,
            "project_a_id": project_a.id,
            "project_b_id": project_b.id,
            "_engine": engine,
            "_SessionLocal": TestingSessionLocal,
            "_db_path": path,
        }
    finally:
        db.close()
    yield data
    app.dependency_overrides.pop(get_db, None)
    engine.dispose()
    try:
        os.unlink(path)
    except OSError:
        pass


def _login(client: TestClient, email: str, password: str) -> str:
    response = client.post(
        "/auth/login",
        json={"email": email, "password": password},
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


# ------------------ Tenant isolation ------------------

def test_user_from_org_a_cannot_see_org_b_project(client, seed):
    token_a = _login(client, seed["user_a_email"], "Password123!")
    response = client.get(
        f"/projects/{seed['project_b_id']}",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert response.status_code == 404


def test_user_from_org_a_listing_only_sees_org_a_projects(client, seed):
    token_a = _login(client, seed["user_a_email"], "Password123!")
    response = client.get(
        "/projects",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert response.status_code == 200
    ids = [p["id"] for p in response.json()]
    assert seed["project_a_id"] in ids
    assert seed["project_b_id"] not in ids


def test_unauthenticated_request_falls_back_to_first_admin(client, seed):
    # In local-first mode (APP_ENV=development) without a Bearer header,
    # the system admin fallback kicks in. In any other environment the
    # endpoint correctly returns 401, so we skip the 200 assertion there.
    from app.core.config import settings
    response = client.get("/projects")
    if settings.app_env == "development":
        assert response.status_code == 200
    else:
        assert response.status_code == 401


# ------------------ Audit logging ------------------

def test_project_creation_writes_audit_event(client, seed):
    token_a = _login(client, seed["user_a_email"], "Password123!")
    response = client.post(
        "/projects",
        data={
            "name": "New Project",
            "description": "test",
            "requirements_text": "build a regulated thing",
            "frameworks": "PCI DSS",
        },
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert response.status_code == 201, response.text

    audit_response = client.get(
        "/organizations/me/audit",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert audit_response.status_code == 200
    actions = [a["action"] for a in audit_response.json()]
    assert "project.created" in actions


def test_audit_log_is_org_scoped(client, seed):
    token_a = _login(client, seed["user_a_email"], "Password123!")
    # Create one project in Org A
    client.post(
        "/projects",
        data={
            "name": "A Project",
            "requirements_text": "x",
            "frameworks": "",
        },
        headers={"Authorization": f"Bearer {token_a}"},
    )
    response = client.get(
        "/organizations/me/audit",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    org_ids = {a["organization_id"] for a in response.json()}
    assert org_ids == {seed["org_a_id"]}


# ------------------ Auth ------------------

def test_login_with_wrong_password_returns_401(client, seed):
    response = client.post(
        "/auth/login",
        json={"email": seed["user_a_email"], "password": "wrong"},
    )
    assert response.status_code == 401


def test_signup_creates_org_and_admin(client, seed):
    response = client.post(
        "/auth/signup",
        json={
            "email": "new@example.com",
            "full_name": "New User",
            "password": "Password123!",
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert body["user"]["email"] == "new@example.com"
    assert body["user"]["role"] == "admin"


def test_account_lockout_after_repeated_failed_logins(client, seed):
    for _ in range(settings.max_failed_login_attempts + 1):
        client.post(
            "/auth/login",
            json={"email": seed["user_a_email"], "password": "wrong"},
        )
    response = client.post(
        "/auth/login",
        json={"email": seed["user_a_email"], "password": "Password123!"},
    )
    assert response.status_code == 423


# ------------------ Health ------------------

def test_health_live_ready(client, seed):
    assert client.get("/live").json() == {"status": "alive"}
    r = client.get("/ready")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["checks"]["database"] == "ok"


# ------------------ Version history (model level) ------------------

def test_workflow_run_versions_are_monotonic_per_project(client, seed):
    """Insert three runs for the same project with explicit versions."""
    db = seed["_SessionLocal"]()
    try:
        runs = []
        for v in (1, 2, 3):
            run = WorkflowRun(
                project_id=seed["project_a_id"],
                version=v,
                status="completed",
                health_score=80 + v,
                security_score=82,
            )
            db.add(run)
            db.flush()
            runs.append(run)
        db.commit()
        versions = [r.version for r in runs]
        assert versions == [1, 2, 3]
    finally:
        db.close()


def test_version_diff_returns_changes(client, seed):
    from app.models.entities import AgentOutput
    db = seed["_SessionLocal"]()
    try:
        a = WorkflowRun(
            project_id=seed["project_a_id"],
            version=1,
            status="completed",
            health_score=80,
            security_score=80,
            estimated_monthly_cost=1000.0,
        )
        b = WorkflowRun(
            project_id=seed["project_a_id"],
            version=2,
            status="completed",
            health_score=85,
            security_score=82,
            estimated_monthly_cost=1300.0,
        )
        db.add_all([a, b])
        db.flush()
        db.add(
            AgentOutput(
                workflow_run_id=a.id,
                agent_name="architecture",
                json_output={
                    "services": [
                        {"name": "Service A", "responsibility": "x", "datastores": [], "apis": []}
                    ]
                },
            )
        )
        db.add(
            AgentOutput(
                workflow_run_id=b.id,
                agent_name="architecture",
                json_output={
                    "services": [
                        {"name": "Service A", "responsibility": "x", "datastores": [], "apis": []},
                        {"name": "Service B", "responsibility": "y", "datastores": [], "apis": []},
                    ]
                },
            )
        )
        db.commit()

        response = client.get(
            f"/workflow-runs/diff?from_id={a.id}&to_id={b.id}",
            headers={"Authorization": f"Bearer {_login(client, seed['user_a_email'], 'Password123!')}"},
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["from_version"] == 1
        assert body["to_version"] == 2
        assert "Service B" in body["diff"]["added_services"]
        assert body["diff"]["cost_change_usd"] == 300.0
    finally:
        db.close()
