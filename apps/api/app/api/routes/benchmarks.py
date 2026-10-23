from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import desc, select

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import BenchmarkRun, User, UserRole
from app.services.benchmarking import run_benchmark_scenario

router = APIRouter(prefix="/benchmarks", tags=["benchmarks"])


@router.get("")
def list_benchmarks(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get all benchmark runs, ordered by most recent."""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can view quality benchmarks.")

    runs = db.scalars(
        select(BenchmarkRun)
        .where(BenchmarkRun.organization_id == current_user.organization_id)
        .order_by(desc(BenchmarkRun.created_at))
    ).all()
    return runs


class RunRequest(BaseModel):
    scenario_id: str


@router.post("/run")
def trigger_benchmark(
    payload: RunRequest,
    background_tasks: BackgroundTasks,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Trigger a benchmark scenario execution."""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can run benchmarks.")
        
    if not current_user.organization_id:
        raise HTTPException(status_code=400, detail="User must belong to an organization.")

    # We run it synchronously for now so the UI can immediately refresh.
    # In production with real LLMs, this MUST be pushed to Celery.
    try:
        run = run_benchmark_scenario(db, payload.scenario_id, current_user.organization_id)
        return {"status": "success", "benchmark_run_id": run.id}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
