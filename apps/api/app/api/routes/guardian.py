import json
import logging
import re
import urllib.request
from datetime import UTC, datetime
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import GuardianSettings, User, UserRole
from app.services import entitlements
from app.services.guardian_orchestrator import build_orchestrator

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/guardian", tags=["guardian"])
legacy_router = APIRouter(prefix="/guardian", tags=["guardian"])

_FREQUENCIES = {"daily", "weekly", "monthly", "manual"}
_RUN_TIME_PATTERN = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
_SLACK_HOSTS = {"hooks.slack.com", "hooks.slack-gov.com"}


class GuardianSettingsPayload(BaseModel):
    frequency: str = "daily"
    run_time: str = "02:00"
    require_approval: bool = True
    slack_webhook_url: str | None = ""


def _validate_payload(payload: GuardianSettingsPayload) -> None:
    if payload.frequency not in _FREQUENCIES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"frequency must be one of {sorted(_FREQUENCIES)}.",
        )
    if not _RUN_TIME_PATTERN.match(payload.run_time):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="run_time must use 24-hour HH:MM format.",
        )
    _validate_slack_webhook(payload.slack_webhook_url)


def _validate_slack_webhook(url: str | None) -> None:
    if not url:
        return
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.hostname not in _SLACK_HOSTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Slack webhook must be an https://hooks.slack.com/ URL.",
        )


def _get_or_create_settings(db, org_id: str) -> GuardianSettings:
    row = db.scalar(
        select(GuardianSettings).where(GuardianSettings.organization_id == org_id)
    )
    if row is None:
        row = GuardianSettings(organization_id=org_id)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def _serialize(row: GuardianSettings) -> dict:
    return {
        "frequency": row.frequency or "daily",
        "run_time": row.run_time or "02:00",
        "require_approval": bool(row.require_approval),
        "slack_webhook_url": row.slack_webhook_url or "",
        "slack_configured": bool(row.slack_webhook_url),
        "last_run_at": row.last_run_at.isoformat() if row.last_run_at else None,
        "last_status": row.last_status or "Not run yet",
        "is_scanning": False,
    }


@router.get("/settings")
def get_guardian_settings(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get Guardian schedule, approval, and notification configuration."""
    data = _serialize(_get_or_create_settings(db, current_user.organization_id))
    if current_user.role not in (UserRole.ADMIN, UserRole.ARCHITECT):
        data["slack_webhook_url"] = ""
    return data


@router.post("/settings")
def update_guardian_settings(
    payload: GuardianSettingsPayload,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update Guardian configuration."""
    if current_user.role not in (UserRole.ADMIN, UserRole.ARCHITECT):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Admins or Architects can modify Guardian configuration.",
        )
    _validate_payload(payload)

    row = _get_or_create_settings(db, current_user.organization_id)
    row.frequency = payload.frequency
    row.run_time = payload.run_time
    row.require_approval = payload.require_approval
    row.slack_webhook_url = (payload.slack_webhook_url or "").strip() or None
    db.commit()
    db.refresh(row)

    return {
        "message": "Guardian settings updated successfully.",
        "settings": _serialize(row),
    }


@router.post("/test-slack")
def test_slack_webhook(
    payload: dict,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Send a test message to the configured Slack webhook."""
    if current_user.role not in (UserRole.ADMIN, UserRole.ARCHITECT):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Admins or Architects can test Guardian notifications.",
        )
    row = _get_or_create_settings(db, current_user.organization_id)
    webhook_url = (payload.get("slack_webhook_url") or row.slack_webhook_url or "").strip()
    if not webhook_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No Slack webhook URL provided.",
        )
    _validate_slack_webhook(webhook_url)

    try:
        request = urllib.request.Request(
            webhook_url,
            data=json.dumps(
                {"text": "Metis Guardian: test notification received."}
            ).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=5) as response:
            if response.status != 200:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Slack returned status {response.status}.",
                )
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Failed to deliver Slack webhook: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not deliver the test message to Slack.",
        ) from exc

    return {"message": "Test message sent to Slack."}


@router.post("/run-now")
def trigger_guardian_scan(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
    _quota=Depends(entitlements.require_guardian_scan_quota),
):
    """Trigger an immediate Guardian drift scan for the caller's organization."""
    if current_user.role not in (UserRole.ADMIN, UserRole.ARCHITECT):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Admins or Architects can run Guardian scans.",
        )

    entitlements.increment_usage(db, organization_id=current_user.organization_id, metric="guardian_scans")
    row = _get_or_create_settings(db, current_user.organization_id)
    scan_failed = False
    try:
        orchestrator = build_orchestrator(db)
        orchestrator.run_all_projects(organization_id=current_user.organization_id)
    except Exception:
        scan_failed = True
        logger.exception("Error executing manual Guardian run")

    row.last_run_at = datetime.now(UTC)
    row.last_status = "Scan failed" if scan_failed else "Scan completed"
    db.commit()
    db.refresh(row)

    if scan_failed:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Guardian scan failed. Check the API logs for details.",
        )
    return {
        "message": "Guardian scan completed.",
        "last_run_at": row.last_run_at.isoformat(),
        "status": row.last_status,
    }


# Legacy router bindings
legacy_router.add_api_route("/settings", get_guardian_settings, methods=["GET"])
legacy_router.add_api_route("/settings", update_guardian_settings, methods=["POST"])
legacy_router.add_api_route("/test-slack", test_slack_webhook, methods=["POST"])
legacy_router.add_api_route("/run-now", trigger_guardian_scan, methods=["POST"])
