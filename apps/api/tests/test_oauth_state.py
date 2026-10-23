from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app


def test_unconfigured_providers_return_503(monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", None)
    monkeypatch.setattr(settings, "github_client_id", None)
    client = TestClient(app)
    assert client.get("/auth/oauth/google/login", follow_redirects=False).status_code == 503
    assert client.get("/auth/oauth/github/login", follow_redirects=False).status_code == 503


def test_google_login_sets_state_cookie(monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", "test-client-id")
    client = TestClient(app)
    response = client.get("/auth/oauth/google/login", follow_redirects=False)
    assert response.status_code in (302, 307)
    location = response.headers["location"]
    state = parse_qs(urlparse(location).query)["state"][0]
    assert state
    assert response.cookies.get("metis_oauth_state") == f"google:{state}"


def test_google_callback_rejects_missing_state(monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", "test-client-id")
    monkeypatch.setattr(settings, "google_client_secret", "test-secret")
    client = TestClient(app)
    client.cookies.set("metis_oauth_state", "google:expected-state")
    response = client.get("/auth/oauth/google/callback?code=abc", follow_redirects=False)
    assert response.status_code == 400
    assert "state" in response.json()["detail"].lower()


def test_google_callback_rejects_mismatched_state(monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", "test-client-id")
    monkeypatch.setattr(settings, "google_client_secret", "test-secret")
    client = TestClient(app)
    client.cookies.set("metis_oauth_state", "google:expected-state")
    response = client.get(
        "/auth/oauth/google/callback?code=abc&state=attacker-state", follow_redirects=False
    )
    assert response.status_code == 400
