from app.services.guardian_orchestrator import _truncate_diff_for_llm
from app.core.config import settings


def test_truncate_diff_compacts_large_diff():
    # Build a diff with many entries to force truncation
    diff = {"added": {"aws_instance": [{"id": f"i-{i}"} for i in range(20)]}, "removed": {}, "modified": {}}
    # Force a very small token budget to trigger truncation
    old_budget = settings.guardian_max_input_tokens
    settings.guardian_max_input_tokens = 1
    compact = _truncate_diff_for_llm(diff)
    settings.guardian_max_input_tokens = old_budget
    assert compact.get("truncated") is True
    assert "aws_instance" in compact["added"]
    info = compact["added"]["aws_instance"]
    assert info["count"] == 20
    assert len(info["examples"]) == 2
    assert info["remainder_hash"] is not None
