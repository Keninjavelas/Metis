"""Health endpoints.

- /health   — process liveness (used by load balancers)
- /live     — process liveness (alias)
- /ready    — readiness probe: pings DB and (if configured) Redis
"""
from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.services.circuit_breaker import circuit_breaker_instance

router = APIRouter(prefix="", tags=["health"])


@router.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "circuit_breakers": circuit_breaker_instance.snapshot_status(),
    }


@router.get("/live")
def live() -> dict:
    return {"status": "alive"}


@router.get("/ready")
def ready(db: Session = Depends(get_db)):
    checks: dict[str, str] = {}
    try:
        db.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception as e:  # pragma: no cover
        checks["database"] = f"fail: {e!s}"

    if settings.workflow_execution_mode == "celery":
        try:
            import redis

            redis.Redis.from_url(settings.redis_url, socket_timeout=2).ping()
            checks["redis"] = "ok"
        except Exception as e:  # pragma: no cover
            checks["redis"] = f"fail: {e!s}"

    healthy = all(value == "ok" for value in checks.values())
    payload = {
        "status": "ok" if healthy else "degraded",
        "checks": checks,
        "env": settings.app_env,
    }
    return payload if healthy else JSONResponse(status_code=503, content=payload)
