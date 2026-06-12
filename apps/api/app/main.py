from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import artifacts, dashboard, demo, guide, health, organizations, projects, providers, workflow_runs
from app.core.config import settings
from app.db.session import init_db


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

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(dashboard.router)
app.include_router(organizations.router)
app.include_router(projects.router)
app.include_router(workflow_runs.router)
app.include_router(guide.router)
app.include_router(artifacts.router)
app.include_router(providers.router)
app.include_router(demo.router)
