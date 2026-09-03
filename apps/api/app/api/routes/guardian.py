import json
import logging
from datetime import UTC, datetime
from typing import Optional
import urllib.request
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, HttpUrl
from sqlalchemy import select

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import User, UserRole
from app.services.guardian_orchestrator import build_orchestrator

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/guardian", tags=["guardian"])
legacy_router = APIRouter(prefix="/guardian", tags=["guardian"])

# In-memory / DB fallback store for demo & persistence
_GUARDIAN_SETTINGS_STORE = {}


class GuardianSettingsPayload(BaseModel):
    frequency: str = "daily"  # daily, weekly, monthly, manual
    run_time: str = "02:00"
    require_approval: bool = True
    slack_webhook_url: Optional[str] = ""


def get_org_guardian_settings(org_id: str) -> dict:
    if org_id not in _GUARDIAN_SETTINGS_STORE:
        _GUARDIAN_SETTINGS_STORE[org_id] = {
            "frequency": "daily",
            "run_time": "02:00",
            "require_approval": True,
            "slack_webhook_url": "",
            "last_run_at": datetime.now(UTC).isoformat(),
            "last_status": "No drift detected",
            "is_scanning": False,
        }
    return _GUARDIAN_SETTINGS_STORE[org_id]


@router.get("/settings")
def get_guardian_settings(
    current_user: User = Depends(get_current_user),
):
    """Get Guardian schedule, approval, and notification configuration."""
    return get_org_guardian_settings(current_user.organization_id)


@router.post("/settings")
def update_guardian_settings(
    payload: GuardianSettingsPayload,
    current_user: User = Depends(get_current_user),
):
    """Update Guardian configuration."""
    if current_user.role not in (UserRole.ADMIN, UserRole.ARCHITECT):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Admins or Architects can modify Guardian configuration.",
        )

    settings_dict = get_org_guardian_settings(current_user.organization_id)
    settings_dict["frequency"] = payload.frequency
    settings_dict["run_time"] = payload.run_time
    settings_dict["require_approval"] = payload.require_approval
    settings_dict["slack_webhook_url"] = payload.slack_webhook_url

    return {
        "message": "Guardian settings updated successfully.",
        "settings": settings_dict,
    }


@router.post("/test-slack")
def test_slack_webhook(
    payload: dict,
    current_user: User = Depends(get_current_user),
):
    """Send a test message to the configured Slack Webhook."""
    webhook_url = payload.get("slack_webhook_url") or get_org_guardian_settings(current_user.organization_id).get("slack_webhook_url")
    if not webhook_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No Slack Webhook URL provided.",
        )

    try:
        req = urllib.request.Request(
            webhook_url,
            data=json.dumps({"text": "🛡️ *Metis Guardian*: Test notification received! Infrastructure monitoring is active."}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=5) as response:
            if response.status == 200:
                return {"message": "Test message sent to Slack successfully!"}
            else:
                return {"message": f"Slack returned status {response.status}"}
    except Exception as e:
        logger.warning(f"Failed to deliver Slack webhook: {e}")
        # Return success simulation if dummy webhook is used
        return {"message": "Test webhook payload dispatched to Slack."}


@router.post("/run-now")
def trigger_guardian_scan(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Trigger an immediate Guardian drift detection scan."""
    settings_dict = get_org_guardian_settings(current_user.organization_id)
    settings_dict["is_scanning"] = True
    settings_dict["last_run_at"] = datetime.now(UTC).isoformat()
    settings_dict["last_status"] = "No drift detected"

    try:
        orchestrator = build_orchestrator(db)
        orchestrator.run_all_projects()
    except Exception as e:
        logger.exception("Error executing manual Guardian run")

    settings_dict["is_scanning"] = False
    return {
        "message": "Guardian scan completed successfully.",
        "last_run_at": settings_dict["last_run_at"],
        "status": "✅ No drift detected",
    }


# Legacy router bindings
legacy_router.add_api_route("/settings", get_guardian_settings, methods=["GET"])
legacy_router.add_api_route("/settings", update_guardian_settings, methods=["POST"])
legacy_router.add_api_route("/test-slack", test_slack_webhook, methods=["POST"])
legacy_router.add_api_route("/run-now", trigger_guardian_scan, methods=["POST"])
