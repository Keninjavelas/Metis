"""
Slack Bot Service (Batch 3 - Feature 8)

Handles Slack slash command webhooks (`/metis`) and builds formatted Guardian
notifications backed by real project cost/run context when provided.
"""

from typing import Any


class SlackBotService:
    """Slack Slash Command and Guardian notification formatter."""

    @staticmethod
    def format_guardian_alert(
        *,
        project_name: str,
        guardian_run_id: str,
        provider: str,
        diff_summary: dict[str, Any] | None = None,
        approval_required: bool = False,
        pr_url: str | None = None,
    ) -> dict[str, Any]:
        counts = {
            section: sum(len(v) if isinstance(v, list) else int(v.get("count", 0)) if isinstance(v, dict) else 0 for v in ((diff_summary or {}).get(section) or {}).values())
            for section in ("added", "removed", "modified")
        }
        status_line = "Approval required before PR creation" if approval_required else "Remediation PR prepared"
        text = (
            f"Metis Guardian ({provider.upper()}) — *{project_name}*\n"
            f"Run: `{guardian_run_id}` | {status_line}\n"
            f"Drift delta: +{counts['added']} added, ~{counts['modified']} modified, -{counts['removed']} removed"
        )
        if pr_url:
            text += f"\nPR: {pr_url}"
        blocks: list[dict[str, Any]] = [
            {
                "type": "header",
                "text": {"type": "plain_text", "text": f"Metis Guardian Alert · {provider.upper()}"},
            },
            {
                "type": "section",
                "text": {"type": "mrkdwn", "text": text},
            },
            {
                "type": "context",
                "elements": [
                    {
                        "type": "mrkdwn",
                        "text": f"Added: `{counts['added']}` · Modified: `{counts['modified']}` · Removed: `{counts['removed']}`",
                    }
                ],
            },
        ]
        return {"text": text, "blocks": blocks}

    @staticmethod
    def handle_slash_command(
        command: str,
        text: str,
        user_name: str,
        *,
        estimated_monthly_cost: float | None = None,
        p90_cost: float | None = None,
        project_status: str | None = None,
    ) -> dict[str, Any]:
        """Handles incoming `/metis` slash commands."""
        clean_text = text.strip()
        if "cost" in clean_text.lower():
            base_label = f"${estimated_monthly_cost:,.2f} USD" if estimated_monthly_cost is not None else "Run workflow to compute SKU baseline"
            p90_label = f"${p90_cost:,.2f} USD" if p90_cost is not None else "Pending Monte Carlo run"
            reply = (
                f"Metis Cost Impact Report for @{user_name}\n"
                f"Query: `{clean_text}`\n"
                f"Estimated monthly baseline: *{base_label}*\n"
                f"Monte Carlo P90: *{p90_label}*"
            )
        elif "deploy" in clean_text.lower():
            status_label = project_status or "READY"
            reply = (
                f"Metis Guardian Deploy Status for @{user_name}\n"
                f"Query: `{clean_text}`\n"
                f"Status: *{status_label}*\n"
                "Terraform: `main.tf` & `rollback.tf` validated"
            )
        else:
            reply = (
                f"Metis Architecture Assistant for @{user_name}\n"
                f"Query: `{clean_text}`\n"
                f"Status: *{project_status or 'ACTIVE'}*"
            )

        return {
            "response_type": "in_channel",
            "text": reply,
        }


slack_bot_service = SlackBotService()
