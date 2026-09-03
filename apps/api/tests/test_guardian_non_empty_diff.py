import json
from unittest.mock import MagicMock

import pytest

from app.services.guardian_orchestrator import GuardianOrchestrator


def test_non_empty_diff_triggers_llm_and_pr(monkeypatch, tmp_path):
    db = MagicMock()

    project = MagicMock()
    project.id = "proj-2"
    project.frameworks = ["aws"]

    db.scalars.return_value.all.return_value = [project]

    # Mock cloud_scanner.get_cloud_diff to return a non-empty diff
    monkeypatch.setattr("app.services.guardian_orchestrator.get_cloud_diff", lambda *args, **kwargs: {"added": {"aws_instance": [{"id": "i-1"}]}, "removed": {}, "modified": {}})

    # Mock LLM generate_or_fallback to return a GuideResponse-like object
    class FakeResult:
        def __init__(self, answer):
            self.answer = answer

    async def fake_generate(*args, **kwargs):
        return FakeResult(answer="resource \"aws_instance\" {\n  # terraform\n}\n"), {"provider_name": "deterministic", "token_count": {"input": 10, "output": 10}}

    monkeypatch.setattr("app.services.guardian_orchestrator.generate_or_fallback", fake_generate)

    # Mock validator to accept the terraform
    class FakeValidator:
        def validate(self, code, dry_run=True):
            return {"valid": True, "validation_mode": "static"}

    # Patch the terraform_validator singleton that the orchestrator imports at runtime
    monkeypatch.setattr("app.services.terraform_validator.validator", FakeValidator())

    # Spy on git_integration.create_pr
    created = {}

    def fake_create_pr(*, project_id, title, files, body=None):
        created["project_id"] = project_id
        created["files"] = files
        return {"pr_url": "file://stub"}

    monkeypatch.setattr("app.services.guardian_orchestrator.git_integration.create_pr", fake_create_pr)

    orchestrator = GuardianOrchestrator(db)
    orchestrator.run_all_projects()

    assert created.get("project_id") == "proj-2"
    assert "main.tf" in created.get("files")
