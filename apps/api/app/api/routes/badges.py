from __future__ import annotations

import time

import redis
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.entities import Project, WorkflowRun

router = APIRouter(prefix="/api/badges", tags=["badges"])

_MEMORY_CACHE: dict[str, tuple[float, str]] = {}
_CACHE_TTL_SECONDS = 3600


def _redis_client():
    try:
        client = redis.from_url(settings.redis_url, decode_responses=True)
        client.ping()
        return client
    except Exception:
        return None


def _cache_get(key: str) -> str | None:
    client = _redis_client()
    if client:
        return client.get(key)
    cached = _MEMORY_CACHE.get(key)
    if not cached:
        return None
    expires_at, value = cached
    if expires_at < time.time():
        _MEMORY_CACHE.pop(key, None)
        return None
    return value


def _cache_set(key: str, value: str) -> None:
    client = _redis_client()
    if client:
        client.setex(key, _CACHE_TTL_SECONDS, value)
        return
    _MEMORY_CACHE[key] = (time.time() + _CACHE_TTL_SECONDS, value)


def _badge_svg(label: str, value: str, accent: str) -> str:
    width = max(220, 14 * len(f"{label}{value}") + 70)
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="32" viewBox="0 0 {width} 32" role="img" aria-label="{label}: {value}">
  <rect width="{width}" height="32" rx="10" fill="#0f172a"/>
  <rect x="2" y="2" width="96" height="28" rx="8" fill="{accent}" fill-opacity="0.18"/>
  <text x="14" y="20" fill="{accent}" font-family="Verdana,Segoe UI,sans-serif" font-size="11" font-weight="700">METIS</text>
  <text x="108" y="20" fill="#f8fafc" font-family="Verdana,Segoe UI,sans-serif" font-size="12" font-weight="700">{label}: {value}</text>
</svg>"""


def _latest_run(db: Session, project_id: str) -> WorkflowRun | None:
    return db.scalar(
        select(WorkflowRun)
        .where(WorkflowRun.project_id == project_id)
        .order_by(WorkflowRun.started_at.desc())
        .limit(1)
    )


def _project_values(db: Session, project_id: str) -> tuple[str, str]:
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    run = _latest_run(db, project_id)
    monthly_cost = (
        f"${run.estimated_monthly_cost:.0f}/mo"
        if run and run.estimated_monthly_cost is not None
        else "n/a"
    )
    score = f"{run.health_score}/100" if run and run.health_score is not None else "n/a"
    return monthly_cost, score


@router.get("/{project_id}/cost.svg")
def project_cost_badge(project_id: str, db: Session = Depends(get_db)):
    cache_key = f"badge:{project_id}:cost"
    cached = _cache_get(cache_key)
    if cached:
        return Response(content=cached, media_type="image/svg+xml")

    cost_value, _ = _project_values(db, project_id)
    svg = _badge_svg("Cost", cost_value, "#22c55e")
    _cache_set(cache_key, svg)
    return Response(content=svg, media_type="image/svg+xml")


@router.get("/{project_id}/score.svg")
def project_score_badge(project_id: str, db: Session = Depends(get_db)):
    cache_key = f"badge:{project_id}:score"
    cached = _cache_get(cache_key)
    if cached:
        return Response(content=cached, media_type="image/svg+xml")

    _, score_value = _project_values(db, project_id)
    svg = _badge_svg("Metis Score", score_value, "#3b82f6")
    _cache_set(cache_key, svg)
    return Response(content=svg, media_type="image/svg+xml")
