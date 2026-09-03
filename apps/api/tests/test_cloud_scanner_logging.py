import logging

from app.services.cloud_scanner import get_cloud_diff


def test_get_cloud_diff_emits_logs(caplog):
    caplog.set_level(logging.INFO, logger="metis.structured")

    class FakeScanner:
        def scan(self, resource_types=None):
            return {"provider": "aws", "resources": {"ec2": {"i-1": {"id": "i-1"}}}}

    def factory(provider_name, credentials):
        return FakeScanner()

    diff = get_cloud_diff("aws", {}, project_id="proj-log-2", scanner_factory=factory)
    # ensure function returns compact diff
    assert isinstance(diff, dict)

    # assert logs present
    messages = [rec.getMessage() for rec in caplog.records if rec.name == "metis.structured"]
    assert any("Starting cloud diff" in m for m in messages)
    assert any("Computed cloud diff" in m for m in messages)
