import json
import logging

from app.services.baseline_service import BaselineService


def test_baseline_save_emits_structured_log(db, caplog):
    caplog.set_level(logging.INFO, logger="metis.structured")
    svc = BaselineService(db)
    snapshot = {"resources": {"ec2": {"i-1": {"id": "i-1"}}}}

    # Call save_snapshot
    baseline = svc.save_snapshot("proj-log", "aws", snapshot)

    # Find structured log entries
    found = False
    for rec in caplog.records:
        if rec.name == "metis.structured":
            try:
                payload = json.loads(rec.getMessage())
                if payload.get("message") == "Saved baseline snapshot" and payload.get("project_id") == "proj-log":
                    found = True
                    break
            except Exception:
                continue

    assert found, "Expected structured log for baseline save"
