from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import TrustedProxyMiddleware


def _client() -> TestClient:
    app = FastAPI()
    app.add_middleware(TrustedProxyMiddleware)

    @app.get("/whoami")
    def whoami(request: Request):
        return {"host": request.client.host if request.client else None}

    return TestClient(app)


def test_forwarded_for_ignored_by_default(monkeypatch):
    monkeypatch.setattr(settings, "trust_proxy_headers", False)
    response = _client().get("/whoami", headers={"X-Forwarded-For": "203.0.113.9"})
    assert response.json()["host"] != "203.0.113.9"


def test_forwarded_for_applied_when_enabled(monkeypatch):
    monkeypatch.setattr(settings, "trust_proxy_headers", True)
    response = _client().get(
        "/whoami", headers={"X-Forwarded-For": "203.0.113.9, 10.0.0.1"}
    )
    assert response.json()["host"] == "203.0.113.9"


def test_invalid_forwarded_for_is_ignored(monkeypatch):
    monkeypatch.setattr(settings, "trust_proxy_headers", True)
    response = _client().get("/whoami", headers={"X-Forwarded-For": "not-an-ip"})
    assert response.json()["host"] != "not-an-ip"
