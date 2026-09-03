from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    artifacts,
    auth,
    benchmarks,
    badges,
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
    snapshots,
    reviews,
    search,
    sessions,
    stream,
    subscriptions,
    team,
    telemetry,
    workflow_runs,
)

from app.core.config import settings
from app.db.session import init_db

from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

limiter = Limiter(key_func=get_remote_address, default_limits=["100/minute"])

@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield

app = FastAPI(
    title="Metis API",
    version="0.1.0",
    description="Local-first solution engineering workflow platform.",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

from starlette.middleware.base import BaseHTTPMiddleware
from fastapi import Request, Response

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response: Response = await call_next(request)
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Content-Security-Policy"] = "default-src 'self'; frame-ancestors 'none'"
        return response

app.add_middleware(SecurityHeadersMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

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
app.include_router(team.router)
app.include_router(team.legacy_router)
app.include_router(pricing.router)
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
