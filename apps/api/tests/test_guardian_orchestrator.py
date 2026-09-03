import json
from unittest.mock import MagicMock

from app.services.guardian_orchestrator import GuardianOrchestrator


def test_no_drift_calls_none(monkeypatch):
    db = MagicMock()

    # Create a fake project list
    project = MagicMock()
    project.id = "proj-1"
    project.frameworks = ["aws"]

    # Mock DB to return our project
    db.scalars.return_value.all.return_value = [project]

    # Patch cloud_scanner.get_cloud_diff to return empty diff
    monkeypatch.setattr("app.services.guardian_orchestrator.get_cloud_diff", lambda *args, **kwargs: {"added": {}, "removed": {}, "modified": {}})

    orchestrator = GuardianOrchestrator(db)

    # Run the orchestrator; should not raise and should log no drift
    orchestrator.run_all_projects()
