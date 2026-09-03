from unittest.mock import MagicMock

from app.services.guardian_orchestrator import GuardianOrchestrator


def test_token_budget_blocks_pr(monkeypatch):
    db = MagicMock()

    project = MagicMock()
    project.id = "proj-3"
    project.frameworks = ["aws"]

    db.scalars.return_value.all.return_value = [project]

    # Return non-empty diff
    monkeypatch.setattr("app.services.guardian_orchestrator.get_cloud_diff", lambda *args, **kwargs: {"added": {"aws_instance": [{"id": "i-1"}]}, "removed": {}, "modified": {}})

    # Fake LLM returns huge token usage to exceed budget
    class FakeResult:
        def __init__(self, answer):
            self.answer = answer

    async def fake_generate(*args, **kwargs):
        return FakeResult(answer="terraform"), {"provider_name": "deterministic", "token_count": {"input": 2000, "output": 0}}

    monkeypatch.setattr("app.services.guardian_orchestrator.generate_or_fallback", fake_generate)

    # Ensure validator would accept, but should not be reached
    class FakeValidator:
        def validate(self, code, dry_run=True):
            return {"valid": True}

    from app.services import terraform_validator
    monkeypatch.setattr("app.services.terraform_validator.validator", FakeValidator())

    created = {}

    def fake_create_pr(*, project_id, title, files, body=None):
        created["project_id"] = project_id
        return {"pr_url": "file://stub"}

    monkeypatch.setattr("app.services.guardian_orchestrator.git_integration.create_pr", fake_create_pr)

    orchestrator = GuardianOrchestrator(db)
    orchestrator.run_all_projects()

    assert created == {}
