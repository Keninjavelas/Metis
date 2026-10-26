import json
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends
from pydantic import BaseModel
from sqlalchemy import func, select

from app.api.deps import get_optional_current_user, require_platform_admin
from app.db.session import get_db
from app.models.entities import TelemetryEvent, User

router = APIRouter(prefix="/telemetry", tags=["telemetry"])

class TelemetryCreate(BaseModel):
    event_name: str
    metadata: dict[str, Any] | None = None

@router.post("")
def record_event(
    payload: TelemetryCreate,
    background_tasks: BackgroundTasks,
    current_user: User | None = Depends(get_optional_current_user),
    db=Depends(get_db)
):
    event = TelemetryEvent(
        event_name=payload.event_name,
        user_id=current_user.id if current_user else None,
        organization_id=current_user.organization_id if current_user else None,
        metadata_json=json.dumps(payload.metadata) if payload.metadata else None
    )
    db.add(event)
    db.commit()
    return {"status": "recorded"}

@router.get("/dashboard")
def get_analytics_dashboard(
    current_user: User = Depends(require_platform_admin),
    db=Depends(get_db)
):
    # Platform-wide: an organization admin sees their own org through the
    # workspace, this dashboard shows every organization.
    total_signups = db.scalar(
        select(func.count(TelemetryEvent.id)).where(
            TelemetryEvent.event_name == "signup",
        )
    )
    total_demos = db.scalar(
        select(func.count(TelemetryEvent.id)).where(
            TelemetryEvent.event_name == "demo_launch",
        )
    )
    total_workflows = db.scalar(
        select(func.count(TelemetryEvent.id)).where(
            TelemetryEvent.event_name == "workflow_run",
        )
    )

    return {
        "metrics": {
            "signups": total_signups or 0,
            "demo_launches": total_demos or 0,
            "workflow_runs": total_workflows or 0
        }
    }
