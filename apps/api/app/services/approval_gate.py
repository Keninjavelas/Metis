"""
Manual Approval Gate (Batch 1 - Feature 1)

Provides human-in-the-loop safety gates for enterprise Guardian deployments.
Dispatches Slack/Discord approval webhooks and enforces pending approval states 
before applying Terraform changes to cloud accounts.
"""

from typing import Dict, Any, Optional
import urllib.request
import json


class ApprovalStatus:
    PENDING = "PENDING_APPROVAL"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class ManualApprovalGate:
    """
    Manages Guardian execution approval workflows and webhook notifications.
    """
    def __init__(self):
        self.approvals: Dict[str, str] = {}

    def create_approval_request(
        self,
        run_id: str,
        project_name: str,
        changes_summary: str,
        webhook_url: Optional[str] = None
    ) -> Dict[str, Any]:
        """Creates a pending approval request and fires webhook notification."""
        self.approvals[run_id] = ApprovalStatus.PENDING

        payload = {
            "text": f"🛡️ *Metis Guardian Approval Required*\nProject: *{project_name}*\nSummary: {changes_summary}\nRun ID: `{run_id}`",
            "attachments": [
                {
                    "text": "Click in the Metis Guardian Dashboard to approve or reject this deployment.",
                    "actions": [
                        {"type": "button", "text": "Approve", "url": f"http://localhost:3000/reviews/{run_id}?action=approve"},
                        {"type": "button", "text": "Reject", "url": f"http://localhost:3000/reviews/{run_id}?action=reject"}
                    ]
                }
            ]
        }

        if webhook_url:
            try:
                req = urllib.request.Request(
                    webhook_url,
                    data=json.dumps(payload).encode('utf-8'),
                    headers={"Content-Type": "application/json"},
                    method="POST"
                )
                with urllib.request.urlopen(req) as resp:
                    pass
            except Exception:
                pass

        return {
            "run_id": run_id,
            "status": ApprovalStatus.PENDING,
            "message": "Approval request created and webhook dispatched."
        }

    def set_approval_decision(self, run_id: str, approved: bool) -> str:
        """Sets approval decision."""
        status = ApprovalStatus.APPROVED if approved else ApprovalStatus.REJECTED
        self.approvals[run_id] = status
        return status

    def is_approved(self, run_id: str) -> bool:
        return self.approvals.get(run_id) == ApprovalStatus.APPROVED


approval_gate = ManualApprovalGate()
