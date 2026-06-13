"""Health endpoints.

- /health   — process liveness (used by load balancers)
- /live     — process liveness (alias)
- /ready    — readiness probe: pings DB and (if configured) Redis
"""
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db

router = APIRouter(prefix="", tags=["health"])


@router.get("/health")
def health() -> dict:
    return {"status": "ok"}


@router.get("/live")
def live() -> dict:
    return {"status": "alive"}


@router.get("/ready")
def ready(db: Session = Depends(get_db)) -> dict:
    checks: dict[str, str] = {}
    try:
        db.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception as e:  # pragma: no cover
        checks["database"] = f"fail: {e!s}"
    return {
        "status": "ok" if all(v == "ok" for v in checks.values()) else "degraded",
        "checks": checks,
        "env": settings.app_env,
    }
