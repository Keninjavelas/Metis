import json
from fastapi import APIRouter, Depends, BackgroundTasks
from sqlalchemy import select, func
from typing import List, Dict, Any, Optional
from pydantic import BaseModel
from datetime import datetime, UTC

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import User, TelemetryEvent

router = APIRouter(prefix="/telemetry", tags=["telemetry"])

class TelemetryCreate(BaseModel):
    event_name: str
    metadata: Optional[Dict[str, Any]] = None

@router.post("")
def record_event(
    payload: TelemetryCreate,
    background_tasks: BackgroundTasks,
    current_user: User | None = Depends(get_current_user),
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
    if current_user.role != "admin":
        return {"error": "Unauthorized"}
        
    # Aggregate data
    total_signups = db.scalar(select(func.count(TelemetryEvent.id)).where(TelemetryEvent.event_name == "signup"))
    total_demos = db.scalar(select(func.count(TelemetryEvent.id)).where(TelemetryEvent.event_name == "demo_launch"))
    total_workflows = db.scalar(select(func.count(TelemetryEvent.id)).where(TelemetryEvent.event_name == "workflow_run"))
    
    return {
        "metrics": {
            "signups": total_signups or 0,
            "demo_launches": total_demos or 0,
            "workflow_runs": total_workflows or 0
        }
    }
