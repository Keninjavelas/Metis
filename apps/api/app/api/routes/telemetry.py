import json
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select

from app.api.deps import get_current_user, get_optional_current_user
from app.db.session import get_db
from app.models.entities import TelemetryEvent, User, UserRole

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
    current_user: User = Depends(get_current_user),
    db=Depends(get_db)
):
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required.")

    org_id = current_user.organization_id
    # Aggregate data scoped to the caller's organization.
    total_signups = db.scalar(
        select(func.count(TelemetryEvent.id)).where(
            TelemetryEvent.event_name == "signup",
            TelemetryEvent.organization_id == org_id,
        )
    )
    total_demos = db.scalar(
        select(func.count(TelemetryEvent.id)).where(
            TelemetryEvent.event_name == "demo_launch",
            TelemetryEvent.organization_id == org_id,
        )
    )
    total_workflows = db.scalar(
        select(func.count(TelemetryEvent.id)).where(
            TelemetryEvent.event_name == "workflow_run",
            TelemetryEvent.organization_id == org_id,
        )
    )
    
    return {
        "metrics": {
            "signups": total_signups or 0,
            "demo_launches": total_demos or 0,
            "workflow_runs": total_workflows or 0
        }
    }
