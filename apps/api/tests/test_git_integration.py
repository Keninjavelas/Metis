import json
from pathlib import Path

import pytest

from app.core.config import settings
from app.services import git_integration


class _Response:
    def __init__(self, status_code: int, payload: dict):
        self.status_code = status_code
        self._payload = payload

    def json(self):
        return self._payload

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")


class _FakeClient:
    def __init__(self, *args, **kwargs):
        self.calls = []

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def get(self, url, **kwargs):
        self.calls.append(("GET", url, kwargs))
        if url.endswith("/git/ref/heads/main"):
            return _Response(200, {"object": {"sha": "base-sha"}})
        if "/contents/" in url:
            return _Response(404, {})
        raise AssertionError(f"unexpected GET {url}")

    def post(self, url, **kwargs):
        self.calls.append(("POST", url, kwargs))
        if url.endswith("/git/refs"):
            return _Response(201, {})
        if url.endswith("/pulls"):
            return _Response(201, {"html_url": "https://github.com/acme/infra/pull/7", "number": 7})
        raise AssertionError(f"unexpected POST {url}")

    def put(self, url, **kwargs):
        self.calls.append(("PUT", url, kwargs))
        return _Response(201, {})


def test_local_draft_is_written_without_fake_pr_url(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "artifact_dir", str(tmp_path))
    monkeypatch.setattr(settings, "github_remediation_token", None)
    monkeypatch.setattr(settings, "github_remediation_repo", None)

    result = git_integration.create_pr(
        project_id="project-123",
        title="Fix drift",
        files={"main.tf": "resource \"aws_s3_bucket\" \"b\" {}"},
        body="body",
    )

    assert result["provider"] == "local"
    assert result["pr_url"] is None
    draft_dir = Path(result["local_path"])
    assert (draft_dir / "main.tf").read_text(encoding="utf-8").startswith("resource")
    manifest = json.loads((draft_dir / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["project_id"] == "project-123"


def test_github_pr_flow(monkeypatch):
    monkeypatch.setattr(settings, "github_remediation_token", "token")
    monkeypatch.setattr(settings, "github_remediation_repo", "acme/infra")
    monkeypatch.setattr(settings, "github_remediation_base_branch", "main")
    created = _FakeClient()
    monkeypatch.setattr(git_integration.httpx, "Client", lambda **kwargs: created)

    result = git_integration.create_pr(
        project_id="project-123",
        title="Fix drift",
        files={"main.tf": "resource \"aws_s3_bucket\" \"b\" {}"},
        body="body",
    )

    assert result["provider"] == "github"
    assert result["pr_url"] == "https://github.com/acme/infra/pull/7"
    assert result["pr_number"] == 7
    pull_calls = [call for call in created.calls if call[1].endswith("/pulls")]
    assert pull_calls, "expected a pull request to be opened"


def test_unsafe_paths_are_rejected(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "artifact_dir", str(tmp_path))
    monkeypatch.setattr(settings, "github_remediation_token", None)
    monkeypatch.setattr(settings, "github_remediation_repo", None)

    with pytest.raises(ValueError):
        git_integration.create_pr(
            project_id="project-123",
            title="Fix drift",
            files={"../evil.tf": "x"},
        )
