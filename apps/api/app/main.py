import ipaddress
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.api.routes import (
    admin,
    artifacts,
    auth,
    badges,
    benchmarks,
    collab,
    cost_estimator,
    dashboard,
    demo,
    deploy,
    feedback,
    guardian,
    guide,
    hackathon,
    health,
    integrations,
    oauth,
    organizations,
    patterns,
    plugins,
    pricing,
    projects,
    providers,
    reviews,
    search,
    sentinel,
    sessions,
    snapshots,
    stream,
    subscriptions,
    team,
    telemetry,
    workflow_runs,
)
from app.core.config import settings
from app.db.session import SessionLocal, init_db

limiter = Limiter(key_func=get_remote_address, default_limits=["100/minute"])


def _run_scheduled_guardian_tick() -> None:
    from app.services.guardian_orchestrator import GuardianOrchestrator

    db = SessionLocal()
    try:
        GuardianOrchestrator(db).run_all_projects()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    scheduler = None
    if getattr(settings, "enable_guardian_scheduler", True) and settings.app_env != "test":
        from app.services.guardian_orchestrator import GuardianOrchestrator

        db = SessionLocal()
        try:
            scheduler = GuardianOrchestrator(db)
            scheduler.scheduler.add_job(
                _run_scheduled_guardian_tick,
                "interval",
                hours=settings.guardian_interval_hours or 24,
                id="guardian_daily_scan",
                replace_existing=True,
            )
            scheduler.scheduler.start()
        except Exception:
            scheduler = None
        finally:
            db.close()

    try:
        yield
    finally:
        if scheduler is not None:
            scheduler.shutdown()

app = FastAPI(
    title="Metis API",
    version="0.1.0",
    description="Local-first solution engineering workflow platform.",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response: Response = await call_next(request)
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Content-Security-Policy"] = "default-src 'self'; frame-ancestors 'none'"
        return response


class TrustedProxyMiddleware:
    """Apply X-Forwarded-For only when the deployment sits behind a trusted proxy.

    Rate limiting, login lockouts, and audit logs key off request.client.host,
    which is the proxy address unless this rewrite is enabled.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if settings.trust_proxy_headers and scope["type"] in {"http", "websocket"}:
            headers = dict(scope.get("headers") or [])
            forwarded_for = headers.get(b"x-forwarded-for")
            if forwarded_for:
                candidate = forwarded_for.split(b",")[0].strip().decode("latin-1")
                try:
                    ipaddress.ip_address(candidate)
                except ValueError:
                    pass
                else:
                    scope = dict(scope)
                    port = scope.get("client", ("", 0))[1]
                    scope["client"] = (candidate, port)
        await self.app(scope, receive, send)


app.add_middleware(SecurityHeadersMiddleware)

cors_origins = settings.allowed_origins
if settings.app_env == "production" and cors_origins == ["*"]:
    cors_origins = [settings.frontend_url.rstrip("/")]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(TrustedProxyMiddleware)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(oauth.router)
app.include_router(search.router)
app.include_router(dashboard.router)
app.include_router(organizations.router)
app.include_router(projects.router)
app.include_router(workflow_runs.router)
app.include_router(reviews.router)
app.include_router(subscriptions.router)
app.include_router(subscriptions.subscriptions_router)
app.include_router(subscriptions.legacy_subscriptions_router)
app.include_router(team.router)
app.include_router(team.legacy_router)
app.include_router(pricing.router)
app.include_router(pricing.legacy_router)
app.include_router(guardian.router)
app.include_router(guardian.legacy_router)
app.include_router(collab.router)
app.include_router(guide.router)
app.include_router(artifacts.router)
app.include_router(providers.router)
app.include_router(demo.router)
app.include_router(benchmarks.router)
app.include_router(integrations.router)
app.include_router(patterns.router)
app.include_router(cost_estimator.router)
app.include_router(stream.router)
app.include_router(deploy.router)
app.include_router(plugins.router)
app.include_router(snapshots.router)
app.include_router(badges.router)
app.include_router(hackathon.router)
app.include_router(sessions.router)
app.include_router(telemetry.router)
app.include_router(feedback.router)
app.include_router(sentinel.router)
app.include_router(admin.router)
