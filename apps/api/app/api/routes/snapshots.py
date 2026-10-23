from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import ArchitectureSnapshot, Project, User, WorkflowRun

router = APIRouter(prefix="/api", tags=["snapshots"])


def _latest_run(db: Session, project_id: str) -> WorkflowRun | None:
    return db.scalar(
        select(WorkflowRun)
        .options(selectinload(WorkflowRun.agent_outputs), selectinload(WorkflowRun.artifacts))
        .where(WorkflowRun.project_id == project_id)
        .order_by(WorkflowRun.started_at.desc())
        .limit(1)
    )


def _item_name(item: object, fallback: str) -> str:
    if isinstance(item, dict):
        name = item.get("name")
        return str(name) if name else fallback
    return str(item) if item else fallback


def _item_field(item: object, field: str, default: str) -> str:
    if isinstance(item, dict):
        value = item.get(field, default)
        return str(value) if value is not None else default
    return default


def _architecture_payload(project: Project, run: WorkflowRun | None) -> dict:
    architecture_output = {}
    if run:
        for output in run.agent_outputs:
            if output.agent_name == "architecture":
                architecture_output = output.json_output or {}
                break

    services = architecture_output.get("services") or []
    datastores = architecture_output.get("datastores") or []
    apis = architecture_output.get("apis") or []

    nodes: list[dict] = []
    edges: list[dict] = []
    service_names = [_item_name(service, f"service-{index + 1}") for index, service in enumerate(services)]

    for index, service in enumerate(services):
        name = service_names[index]
        nodes.append(
            {
                "id": name,
                "label": name,
                "type": _item_field(service, "type", "Service"),
                "description": _item_field(service, "responsibility", ""),
                "isApi": True,
            }
        )
        if index > 0:
            edges.append(
                {
                    "source": service_names[index - 1],
                    "target": name,
                    "label": "event flow",
                }
            )

    for index, datastore in enumerate(datastores):
        name = _item_name(datastore, f"datastore-{index + 1}")
        description = _item_field(datastore, "purpose", _item_field(datastore, "responsibility", ""))
        nodes.append(
            {
                "id": name,
                "label": name,
                "type": _item_field(datastore, "type", "Datastore"),
                "description": description,
                "isDatabase": True,
            }
        )
        if service_names:
            edges.append(
                {
                    "source": service_names[min(index, len(service_names) - 1)],
                    "target": name,
                    "label": "reads/writes",
                }
            )

    for index, api in enumerate(apis):
        name = _item_name(api, f"api-{index + 1}")
        nodes.append(
            {
                "id": name,
                "label": name,
                "type": _item_field(api, "protocol", "API"),
                "description": _item_field(api, "description", ""),
                "isFrontend": index == 0,
            }
        )
        if service_names:
            edges.append(
                {
                    "source": name,
                    "target": service_names[0],
                    "label": _item_field(api, "protocol", "HTTP"),
                }
            )

    if not nodes:
        nodes = [
            {
                "id": "brief",
                "label": project.name,
                "type": "Architecture",
                "description": project.description or (project.source_text or "")[:180],
                "isApi": True,
            }
        ]

    return {"nodes": nodes, "edges": edges}


def _snapshot_slug(db: Session) -> str:
    while True:
        slug = secrets.token_urlsafe(6).replace("_", "").replace("-", "")[:10].lower()
        exists = db.scalar(select(ArchitectureSnapshot.id).where(ArchitectureSnapshot.slug == slug))
        if not exists:
            return slug


@router.post("/projects/{project_id}/snapshot")
def create_snapshot(
    project_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = db.scalar(
        select(Project).where(
            Project.id == project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    run = _latest_run(db, project.id)
    architecture_json = _architecture_payload(project, run)
    cost_breakdown = run.cost_breakdown if run and run.cost_breakdown else {}
    snapshot = ArchitectureSnapshot(
        project_id=project.id,
        slug=_snapshot_slug(db),
        title=project.name,
        description=project.description or "Shared architecture snapshot",
        architecture_json=architecture_json,
        cost_breakdown=cost_breakdown,
        cost_monthly=run.estimated_monthly_cost if run else None,
        metis_score=run.health_score if run else None,
        risk_score=run.security_score if run else None,
    )
    db.add(snapshot)
    db.commit()
    db.refresh(snapshot)

    return {
        "id": snapshot.id,
        "slug": snapshot.slug,
        "snapshot_url": f"/snapshot/{snapshot.slug}",
        "title": snapshot.title,
    }


@router.get("/snapshots/{slug}")
def get_snapshot(slug: str, db: Session = Depends(get_db)):
    snapshot = db.scalar(select(ArchitectureSnapshot).where(ArchitectureSnapshot.slug == slug))
    if not snapshot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Snapshot not found.")

    return {
        "id": snapshot.id,
        "project_id": snapshot.project_id,
        "slug": snapshot.slug,
        "title": snapshot.title,
        "description": snapshot.description,
        "architecture_json": snapshot.architecture_json,
        "cost_breakdown": snapshot.cost_breakdown,
        "cost_monthly": snapshot.cost_monthly,
        "metis_score": snapshot.metis_score,
        "risk_score": snapshot.risk_score,
        "created_at": snapshot.created_at.isoformat() if snapshot.created_at else None,
    }
