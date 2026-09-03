"""Minimal git integration stub for creating remediation PRs.

This module provides a simple `create_pr` function interface used by the
Guardian orchestrator. For P0 this creates a local branch and returns a
fake PR payload. Replace with real GitHub/GitLab integration in Task 4.
"""
from __future__ import annotations

import json
import logging
from typing import Dict, Any

logger = logging.getLogger(__name__)


def create_pr(*, project_id: str, title: str, files: Dict[str, str], body: str | None = None) -> Dict[str, Any]:
    # For now, write proposed files into a local artifacts directory and return a stubbed PR object
    from pathlib import Path
    artifacts_dir = Path("./data/artifacts/guardian_prs")
    artifacts_dir.mkdir(parents=True, exist_ok=True)

    branch_dir = artifacts_dir / f"{project_id}_{int(__import__('time').time())}"
    branch_dir.mkdir(parents=True, exist_ok=True)
    for name, content in files.items():
        (branch_dir / name).write_text(content, encoding="utf-8")

    pr = {
        "project_id": project_id,
        "title": title,
        "files": list(files.keys()),
        "pr_url": f"file://{branch_dir.as_posix()}",
        "body": body,
    }
    logger.info("Created stub PR: %s", json.dumps(pr))
    return pr


__all__ = ["create_pr"]
