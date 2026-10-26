"""Changing your own password is the one credential action every signed-in role gets.

The account settings page depends on POST /auth/password/change, so pin the
contract: the current password must verify, the replacement must be at least
eight characters, the signing-in session survives, and the others do not.
"""
from uuid import uuid4

from fastapi.testclient import TestClient

from app.db.session import get_db
from app.main import app
from app.models.entities import User
from app.services.auth import verify_password


def _client(db) -> TestClient:
    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app)


def _headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _signup(client: TestClient, password: str = "originalpass") -> tuple[str, str]:
    email = f"rotate-{uuid4()}@accounts.local"
    response = client.post(
        "/auth/signup",
        json={"email": email, "full_name": "Rina Rotate", "password": password},
    )
    assert response.status_code in (200, 201), response.text
    return email, response.json()["access_token"]


def test_change_password_requires_the_current_one(db):
    client = _client(db)
    email, token = _signup(client)

    response = client.post(
        "/auth/password/change",
        headers=_headers(token),
        json={"current_password": "guess-me-not", "new_password": "replacement1"},
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "Current password is incorrect."

    login = client.post("/auth/login", json={"email": email, "password": "originalpass"})
    assert login.status_code == 200
    app.dependency_overrides.clear()


def test_change_password_swaps_the_credential_and_keeps_this_session(db):
    client = _client(db)
    email, token = _signup(client)
    other = client.post("/auth/login", json={"email": email, "password": "originalpass"}).json()["access_token"]

    response = client.post(
        "/auth/password/change",
        headers=_headers(token),
        json={"current_password": "originalpass", "new_password": "replacement1"},
    )
    assert response.status_code == 200
    assert response.json()["message"] == "Password updated."

    assert client.post("/auth/login", json={"email": email, "password": "originalpass"}).status_code == 401
    assert client.post("/auth/login", json={"email": email, "password": "replacement1"}).status_code == 200
    # Rotating the password signs out the other device but never this one.
    assert client.get("/auth/me", headers=_headers(other)).status_code == 401
    assert client.get("/auth/me", headers=_headers(token)).status_code == 200
    app.dependency_overrides.clear()


def test_change_password_enforces_the_minimum_length(db):
    client = _client(db)
    _, token = _signup(client)

    response = client.post(
        "/auth/password/change",
        headers=_headers(token),
        json={"current_password": "originalpass", "new_password": "short"},
    )
    assert response.status_code == 422
    app.dependency_overrides.clear()


def test_changed_password_is_stored_hashed(db):
    client = _client(db)
    _, token = _signup(client)

    client.post(
        "/auth/password/change",
        headers=_headers(token),
        json={"current_password": "originalpass", "new_password": "replacement1"},
    )

    me = client.get("/auth/me", headers=_headers(token)).json()
    stored = db.query(User).filter(User.id == me["id"]).one()
    assert stored.hashed_password != "replacement1"
    assert verify_password("replacement1", stored.hashed_password) is True
    assert verify_password("originalpass", stored.hashed_password) is False
    app.dependency_overrides.clear()
