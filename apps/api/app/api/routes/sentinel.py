"""Ingest endpoint for the VPC-hosted Sentinel drift agent.

Sentinel scans a customer network locally and posts only an anonymized diff.
The platform records who reported what, so drift arrives even when the
customer's cloud account is not reachable from the API.
"""
from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import AgentOutput, Project, User, WorkflowRun
from app.services import audit
from app.services.baseline_service import BaselineService
from app.services.incident_correlation import IncidentCorrelationEngine

router = APIRouter(prefix="/api/v1/sentinel", tags=["sentinel"])


class SentinelDiffPayload(BaseModel):
    provider: str = Field(min_length=2, max_length=40)
    region: str | None = None
    anonymized_account_hash: str | None = None
    drift_detected: bool = False
    diff: dict[str, Any] = Field(default_factory=dict)
    project_id: str | None = None


@router.post("/diff", status_code=status.HTTP_202_ACCEPTED)
def ingest_sentinel_diff(
    payload: SentinelDiffPayload,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = None
    if payload.project_id:
        project = db.get(Project, payload.project_id)
        if not project or project.organization_id != current_user.organization_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Project not found.",
            )
    else:
        project = db.scalar(
            select(Project)
            .where(Project.organization_id == current_user.organization_id)
            .order_by(Project.created_at.desc())
        )

    counts = {
        section: sum(
            len(value)
            for value in payload.diff.get(section, {}).values()
            if isinstance(value, list)
        )
        for section in ("added", "removed", "modified")
    }
    received_at = datetime.now(UTC)

    baseline_id: str | None = None
    if project is not None:
        snapshot_payload = {
            "provider": payload.provider.lower(),
            "region": payload.region,
            "anonymized_account_hash": payload.anonymized_account_hash,
            "drift_detected": payload.drift_detected,
            "resources": payload.diff,
            "counts": counts,
            "source": "sentinel",
            "captured_at": received_at.isoformat(),
        }
        baseline = BaselineService(db).save_snapshot(
            project.id, payload.provider.lower(), snapshot_payload
        )
        baseline_id = baseline.id

    correlation: dict[str, Any] | None = None
    if project is not None and (payload.drift_detected or any(counts.values())):
        latest_run = db.scalar(
            select(WorkflowRun)
            .where(WorkflowRun.project_id == project.id)
            .order_by(WorkflowRun.started_at.desc())
        )
        usg_graph = None
        if latest_run:
            usg_row = db.scalar(
                select(AgentOutput).where(
                    AgentOutput.workflow_run_id == latest_run.id,
                    AgentOutput.agent_name == "unified_state_graph",
                )
            )
            usg_graph = usg_row.json_output if usg_row else None
        correlation = IncidentCorrelationEngine.correlate_incident(
            incident_id=baseline_id or f"sentinel-{project.id[:8]}",
            title=f"Sentinel drift report ({payload.provider.upper()})",
            affected_services=list(payload.diff.keys()) or [payload.provider],
            root_cause="Drift reported by VPC Sentinel scanner.",
            state_graph=usg_graph,
            drift_diff=payload.diff,
            adrs=latest_run.adrs if latest_run else None,
        )

    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="sentinel.diff_received",
        resource_type="project" if project else "organization",
        resource_id=project.id if project else current_user.organization_id,
        request=request,
        metadata={
            "provider": payload.provider.lower(),
            "region": payload.region,
            "anonymized_account_hash": payload.anonymized_account_hash,
            "drift_detected": payload.drift_detected,
            "counts": counts,
            "diff": payload.diff,
            "baseline_snapshot_id": baseline_id,
            "correlation": correlation,
            "received_at": received_at.isoformat(),
        },
    )
    db.commit()

    return {
        "status": "accepted",
        "drift_detected": payload.drift_detected,
        "counts": counts,
        "project_id": project.id if project else None,
        "baseline_snapshot_id": baseline_id,
        "correlation": correlation,
        "received_at": received_at.isoformat(),
    }
