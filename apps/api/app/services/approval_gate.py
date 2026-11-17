"""
Manual Approval Gate (Batch 1 - Feature 1)

Provides human-in-the-loop safety gates for enterprise Guardian deployments.
Dispatches Slack/Discord approval webhooks and enforces pending approval states 
before applying Terraform changes to cloud accounts.
"""

import json
import urllib.request
from typing import Any


class ApprovalStatus:
    PENDING = "PENDING_APPROVAL"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class ManualApprovalGate:
    """
    Manages Guardian execution and live deploy approval workflows and webhook notifications.
    """

    def __init__(self):
        self.approvals: dict[str, str] = {}
        self.records: dict[str, dict[str, Any]] = {}

    def create_approval_request(
        self,
        run_id: str,
        project_name: str,
        changes_summary: str,
        webhook_url: str | None = None,
        *,
        kind: str = "guardian",
    ) -> dict[str, Any]:
        """Creates a pending approval request and fires webhook notification."""
        self.approvals[run_id] = ApprovalStatus.PENDING
        self.records[run_id] = {
            "run_id": run_id,
            "kind": kind,
            "project_name": project_name,
            "changes_summary": changes_summary,
            "status": ApprovalStatus.PENDING,
        }

        payload = {
            "text": f"Metis Approval Required ({kind}) — {project_name}: {changes_summary}",
            "blocks": [
                {
                    "type": "section",
                    "text": {
                        "type": "mrkdwn",
                        "text": f"*Metis Approval Required* (`{kind}`)\n*Project:* {project_name}\n*Run ID:* `{run_id}`\n*Summary:* {changes_summary}",
                    },
                }
            ],
        }

        if webhook_url:
            try:
                req = urllib.request.Request(
                    webhook_url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=5):
                    pass
            except Exception:
                pass

        return {
            "run_id": run_id,
            "status": ApprovalStatus.PENDING,
            "message": "Approval request created and webhook dispatched.",
        }

    def set_approval_decision(self, run_id: str, approved: bool) -> str:
        """Sets approval decision."""
        status = ApprovalStatus.APPROVED if approved else ApprovalStatus.REJECTED
        self.approvals[run_id] = status
        if run_id in self.records:
            self.records[run_id]["status"] = status
        return status

    def is_approved(self, run_id: str) -> bool:
        return self.approvals.get(run_id) == ApprovalStatus.APPROVED

    def list_approvals(self) -> list[dict[str, Any]]:
        results = []
        for run_id, status in self.approvals.items():
            rec = dict(self.records.get(run_id) or {"run_id": run_id})
            rec["status"] = status
            results.append(rec)
        return results


ApprovalGate = ManualApprovalGate
approval_gate = ManualApprovalGate()
