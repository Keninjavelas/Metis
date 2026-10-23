from datetime import UTC, datetime
from unittest.mock import AsyncMock, patch
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.api.deps import get_current_user
from app.db.session import get_db
from app.main import app
from app.models.entities import Organization, Project, User, UserRole, WorkflowRun
from app.services.jira_integration import validate_jira_base_url

VALID_ADR = {
    "decision": "Use PCI-DSS segmentation",
    "context": "Payments require isolation",
    "alternatives_considered": ["Shared database"],
    "pros": ["Compliance"],
    "cons": ["Cost"],
    "rejected_alternatives": ["Shared database"],
    "final_recommendation": "Use segmentation",
    "expected_consequences": ["Audit scope reduced"],
}


def _seed_user(db, org: Organization | None = None) -> User:
    if org is None:
        org = Organization(name=f"Jira Org {uuid4()}")
        db.add(org)
        db.flush()
    user = User(
        email=f"user-{uuid4()}@jira.local",
        full_name="Jira User",
        role=UserRole.ADMIN,
        organization_id=org.id,
        hashed_password="unused",
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _seed_run(db, org: Organization, adrs: list[dict] | None) -> WorkflowRun:
    project = Project(
        name="Jira Project",
        source_text="Design a payments platform",
        organization_id=org.id,
        frameworks=["PCI DSS"],
    )
    db.add(project)
    db.flush()
    run = WorkflowRun(
        project_id=project.id,
        version=1,
        status="completed",
        adrs=adrs,
        started_at=datetime.now(UTC),
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def _client(db, user: User | None = None) -> TestClient:
    app.dependency_overrides[get_db] = lambda: db
    if user is not None:
        app.dependency_overrides[get_current_user] = lambda: user
    return TestClient(app)


@pytest.mark.parametrize(
    "url",
    [
        "http://acme.atlassian.net",
        "https://localhost",
        "https://127.0.0.1",
        "https://169.254.169.254",
        "https://user:pass@acme.atlassian.net",
        "https://acme.atlassian.net/rest/api",
        "https://evil.example.com",
        "https://atlassian.net.evil.com",
        "https://atlassian.net",
    ],
)
def test_validate_jira_base_url_rejects_unsafe_targets(url):
    with pytest.raises(ValueError):
        validate_jira_base_url(url)


def test_validate_jira_base_url_accepts_atlassian_subdomains():
    assert validate_jira_base_url("https://acme.atlassian.net") == "https://acme.atlassian.net"
    assert (
        validate_jira_base_url("https://acme.atlassian.net/")
        == "https://acme.atlassian.net/"
    )


def test_jira_endpoints_require_authentication(db):
    client = _client(db)
    response = client.post(
        "/integrations/jira/test-connection",
        json={
            "base_url": "https://acme.atlassian.net",
            "email": "a@b.com",
            "api_token": "token",
        },
    )
    assert response.status_code == 401
    app.dependency_overrides.clear()


def test_jira_endpoint_rejects_disallowed_host(db):
    user = _seed_user(db)
    client = _client(db, user)
    response = client.post(
        "/integrations/jira/test-connection",
        json={
            "base_url": "http://169.254.169.254/latest/meta-data",
            "email": "a@b.com",
            "api_token": "token",
        },
    )
    assert response.status_code == 400
    app.dependency_overrides.clear()


def test_create_ticket_requires_adrs(db):
    user = _seed_user(db)
    run = _seed_run(db, user.organization, adrs=None)
    client = _client(db, user)
    response = client.post(
        "/integrations/jira/create-ticket",
        json={
            "project_key": "PROJ",
            "workflow_run_id": run.id,
            "jira_config": {
                "base_url": "https://acme.atlassian.net",
                "email": "a@b.com",
                "api_token": "token",
            },
        },
    )
    assert response.status_code == 400
    app.dependency_overrides.clear()


def test_create_ticket_rejects_cross_org_run(db):
    owner = _seed_user(db)
    outsider = _seed_user(db)
    run = _seed_run(db, owner.organization, adrs=[VALID_ADR])
    client = _client(db, outsider)
    response = client.post(
        "/integrations/jira/create-ticket",
        json={
            "project_key": "PROJ",
            "workflow_run_id": run.id,
            "jira_config": {
                "base_url": "https://acme.atlassian.net",
                "email": "a@b.com",
                "api_token": "token",
            },
        },
    )
    assert response.status_code == 403
    app.dependency_overrides.clear()


def test_create_ticket_persists_integration_link(db):
    user = _seed_user(db)
    run = _seed_run(db, user.organization, adrs=[VALID_ADR])
    client = _client(db, user)
    payload = {
        "project_key": "PROJ",
        "workflow_run_id": run.id,
        "jira_config": {
            "base_url": "https://acme.atlassian.net",
            "email": "a@b.com",
            "api_token": "token",
        },
    }

    with patch(
        "app.api.routes.integrations.JiraIntegration.create_adr_ticket",
        new=AsyncMock(return_value={"key": "PROJ-7", "id": "1007", "self": "https://acme.atlassian.net/browse/PROJ-7"}),
    ):
        response = client.post("/integrations/jira/create-ticket", json=payload)

    assert response.status_code == 200
    assert response.json()["ticket_key"] == "PROJ-7"

    db.expire_all()
    refreshed = db.get(WorkflowRun, run.id)
    assert refreshed.integration_links is not None
    assert refreshed.integration_links[0]["provider"] == "jira"
    assert refreshed.integration_links[0]["ticket_key"] == "PROJ-7"
    app.dependency_overrides.clear()
