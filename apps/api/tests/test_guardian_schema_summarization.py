from app.services.guardian_orchestrator import _truncate_diff_for_llm
from app.core.config import settings


def test_schema_aware_summarization_filters_sensitive_keys():
    old = settings.guardian_max_input_tokens
    settings.guardian_max_input_tokens = 1
    diff = {
        "added": {
            "aws_s3_bucket": [
                {"id": "b-1", "name": "bucket1", "private_key": "SECRET", "region": "us-east-1"},
                {"id": "b-2", "name": "bucket2", "password": "p@ss", "region": "us-east-1"},
            ]
        },
        "removed": {},
        "modified": {},
    }
    compact = _truncate_diff_for_llm(diff)
    settings.guardian_max_input_tokens = old
    info = compact["added"]["aws_s3_bucket"]
    assert "schema" in info
    # Sensitive keys should not appear in schema
    assert "private_key" not in info["schema"]
    assert "password" not in info["schema"]
    assert "name" in info["schema"]
