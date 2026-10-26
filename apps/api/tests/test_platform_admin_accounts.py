"""Platform-owner visibility: who signed up, on which tier, behind an allowlist.

Self-serve signup makes its creator an ADMIN of their own organization, so an
organization role must never be enough to read other tenants. These tests pin
that gate in both directions.
"""
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.models.entities import Organization, Project, SubscriptionTier, User, UserRole
from app.schemas.api import UserRead


@pytest.fixture(autouse=True)
def _clean_tenancy(db):
    """The directory reports platform-wide totals, so this module needs exact counts."""
    db.execute(delete(Project))
    db.execute(delete(User))
    db.execute(delete(Organization))
    db.commit()
    yield


def _seed_org(db, name: str, tier: SubscriptionTier, *, seeded: bool = False) -> Organization:
    org = Organization(name=name, subscription_tier=tier, is_seeded=seeded)
    db.add(org)
    db.commit()
    db.refresh(org)
    return org


def _seed_user(
    db,
    org: Organization,
    *,
    email: str | None = None,
    full_name: str = "Platform Member",
    role: UserRole = UserRole.ADMIN,
    email_verified: bool = True,
) -> User:
    user = User(
        email=email or f"user-{uuid4()}@accounts.local",
        full_name=full_name,
        role=role,
        organization_id=org.id,
        hashed_password="unused",
        is_active=True,
        email_verified=email_verified,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _client(db, user: User | None = None) -> TestClient:
    app.dependency_overrides[get_db] = lambda: db
    if user is not None:
        app.dependency_overrides[get_current_user] = lambda: user
    return TestClient(app)


def _allowlist(monkeypatch, *emails: str) -> None:
    monkeypatch.setattr(settings, "platform_admin_emails", list(emails))


def test_directory_denies_an_organization_admin(monkeypatch, db):
    _allowlist(monkeypatch)
    tenant_admin = _seed_user(db, _seed_org(db, "Acme", SubscriptionTier.PRO))

    client = _client(db, tenant_admin)
    for path in ("/admin/accounts", "/admin/accounts/summary", "/telemetry/dashboard", "/feedback"):
        response = client.get(path)
        assert response.status_code == 403, path
        assert response.json()["detail"] == "Requires a platform administrator account."
    app.dependency_overrides.clear()


def test_directory_requires_authentication(monkeypatch, db):
    _allowlist(monkeypatch, "owner@metis.local")
    assert _client(db).get("/admin/accounts").status_code == 401


def test_allowlist_matches_case_and_whitespace(monkeypatch, db):
    owner = _seed_user(db, _seed_org(db, "Own Org", SubscriptionTier.STARTER), email="owner@metis.local")
    _allowlist(monkeypatch, "  OWNER@Metis.Local ")

    response = _client(db, owner).get("/admin/accounts")
    assert response.status_code == 200
    app.dependency_overrides.clear()


def test_directory_lists_every_org_with_creator_and_tier(monkeypatch, db):
    owner = _seed_user(db, _seed_org(db, "Own Org", SubscriptionTier.STARTER), email="owner@metis.local")
    _allowlist(monkeypatch, owner.email)

    acme = _seed_org(db, "Acme", SubscriptionTier.PRO)
    founder = _seed_user(db, acme, email="founder@acme.local", full_name="Ada Architect")
    _seed_user(db, acme, email="teammate@acme.local", role=UserRole.ARCHITECT)
    globex = _seed_org(db, "Globex", SubscriptionTier.TEAM)
    _seed_user(db, globex, email="lead@globex.local")

    for name, org, is_demo in (
        ("Paid run", acme, False),
        ("Template", acme, True),
        ("Other", globex, False),
    ):
        db.add(
            Project(
                name=name,
                source_text="requirements",
                organization_id=org.id,
                is_demo=is_demo,
            )
        )
    db.commit()

    payload = _client(db, owner).get("/admin/accounts").json()

    rows = {row["organization_name"]: row for row in payload["accounts"]}
    assert set(rows) == {"Own Org", "Acme", "Globex"}

    acme_row = rows["Acme"]
    assert acme_row["subscription_tier"] == "pro"
    assert acme_row["members"] == 2
    assert acme_row["projects"] == 2
    assert acme_row["demo_projects"] == 1
    # The oldest member is the account creator, not whoever joined later.
    assert acme_row["creator"]["email"] == founder.email
    assert acme_row["creator"]["full_name"] == "Ada Architect"
    assert acme_row["creator"]["role"] == "admin"
    assert acme_row["creator"]["email_verified"] is True

    assert payload["total"] == 3
    summary = payload["summary"]
    assert summary["organizations"] == 3
    assert summary["users"] == 4
    assert summary["tiers"] == {"starter": 1, "pro": 1, "team": 1, "enterprise": 0}
    assert summary["pro_or_above"] == 2
    app.dependency_overrides.clear()


def test_directory_filters_by_tier_and_search(monkeypatch, db):
    owner = _seed_user(db, _seed_org(db, "Own Org", SubscriptionTier.STARTER), email="owner@metis.local")
    _allowlist(monkeypatch, owner.email)

    pro_org = _seed_org(db, "Nimbus", SubscriptionTier.PRO)
    _seed_user(db, pro_org, email="cto@nimbus.local", full_name="Nina Nimbus")
    _seed_user(db, _seed_org(db, "Onprem", SubscriptionTier.ENTERPRISE), email="ops@onprem.local")

    client = _client(db, owner)

    pro_only = client.get("/admin/accounts", params={"tier": "pro"}).json()
    assert [row["organization_name"] for row in pro_only["accounts"]] == ["Nimbus"]
    assert pro_only["total"] == 1
    # The summary stays platform-wide so the filters never hide the tier mix.
    assert pro_only["summary"]["organizations"] == 3

    by_email = client.get("/admin/accounts", params={"q": "cto@nimbus"}).json()
    assert [row["organization_name"] for row in by_email["accounts"]] == ["Nimbus"]

    by_org_name = client.get("/admin/accounts", params={"q": "ONPREM"}).json()
    assert [row["organization_name"] for row in by_org_name["accounts"]] == ["Onprem"]

    assert client.get("/admin/accounts", params={"tier": "not-a-tier"}).json()["total"] == 3
    app.dependency_overrides.clear()


def test_directory_orders_newest_first_and_pages(monkeypatch, db):
    owner = _seed_user(db, _seed_org(db, "Own Org", SubscriptionTier.STARTER), email="owner@metis.local")
    _allowlist(monkeypatch, owner.email)
    for index in range(4):
        _seed_user(db, _seed_org(db, f"Org {index}", SubscriptionTier.STARTER))

    client = _client(db, owner)
    first = client.get("/admin/accounts", params={"page": 1, "page_size": 2}).json()
    second = client.get("/admin/accounts", params={"page": 2, "page_size": 2}).json()

    assert first["total"] == 5
    assert len(first["accounts"]) == 2 and len(second["accounts"]) == 2
    assert {row["organization_id"] for row in first["accounts"]}.isdisjoint(
        {row["organization_id"] for row in second["accounts"]}
    )
    assert client.get("/admin/accounts", params={"page_size": 500}).status_code == 422
    app.dependency_overrides.clear()


def test_summary_endpoint_matches_directory_summary(monkeypatch, db):
    owner = _seed_user(db, _seed_org(db, "Own Org", SubscriptionTier.PRO), email="owner@metis.local")
    _allowlist(monkeypatch, owner.email)
    _seed_user(db, _seed_org(db, "Unverified Co", SubscriptionTier.STARTER), email_verified=False)

    summary = _client(db, owner).get("/admin/accounts/summary").json()
    assert summary["organizations"] == 2
    assert summary["unverified_users"] == 1
    assert summary["tiers"] == {"starter": 1, "pro": 1, "team": 0, "enterprise": 0}
    # A fresh signup lands inside the 7-day window.
    assert summary["signups_last_7_days"] == 2
    assert summary["signups_last_30_days"] == 2
    app.dependency_overrides.clear()


def test_serialized_user_admits_the_platform_owner(monkeypatch, db):
    owner = _seed_user(db, _seed_org(db, "Own Org", SubscriptionTier.STARTER), email="owner@metis.local")
    tenant_admin = _seed_user(db, _seed_org(db, "Acme", SubscriptionTier.TEAM), email="cto@acme.local")
    _allowlist(monkeypatch, owner.email)

    # The client gates the ledger link on this flag, so it must never be true for
    # an account that merely signed up.
    assert UserRead.model_validate(owner).is_platform_admin is True
    assert UserRead.model_validate(tenant_admin).is_platform_admin is False


def test_directory_separates_the_demo_seed_from_real_signups(monkeypatch, db):
    owner = _seed_user(db, _seed_org(db, "Own Org", SubscriptionTier.STARTER), email="owner@metis.local")
    _allowlist(monkeypatch, owner.email)
    _seed_org(db, "Acme", SubscriptionTier.PRO)
    _seed_user(db, _seed_org(db, "Guest Org", SubscriptionTier.ENTERPRISE, seeded=True), email="guest@metis.local")

    client = _client(db, owner)
    rows = {row["organization_name"]: row for row in client.get("/admin/accounts").json()["accounts"]}
    assert rows["Guest Org"]["is_seeded"] is True
    assert rows["Acme"]["is_seeded"] is False

    real_only = client.get("/admin/accounts", params={"include_seeded": "false"}).json()
    assert {row["organization_name"] for row in real_only["accounts"]} == {"Own Org", "Acme"}
    assert real_only["total"] == 2
    # Hiding the seed from the table never rewrites the platform-wide counts; it
    # only reports how much of them is seed data.
    assert real_only["summary"]["organizations"] == 3
    assert real_only["summary"]["seeded_organizations"] == 1
    # The seeded tenant is ENTERPRISE, but it is not a paying customer.
    assert real_only["summary"]["pro_or_above"] == 1
    assert real_only["summary"]["tiers"]["enterprise"] == 1
    # Its creator arrived with the seed script, not a signup this week.
    assert real_only["summary"]["users"] == 2
    assert real_only["summary"]["signups_last_7_days"] == 1
    app.dependency_overrides.clear()


def test_signup_never_marks_an_organization_as_seeded(db):
    client = _client(db)
    response = client.post(
        "/auth/signup",
        json={"email": f"founder-{uuid4()}@accounts.local", "full_name": "Nia Founder", "password": "originalpass"},
    )
    assert response.status_code in (200, 201), response.text
    organization_id = response.json()["user"]["organization_id"]

    assert db.scalar(
        select(Organization.id).where(
            Organization.id == organization_id,
            Organization.is_seeded.is_(True),
        )
    ) is None
    app.dependency_overrides.clear()
