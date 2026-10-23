import uuid

from fastapi.testclient import TestClient

from app.api.deps import get_current_user
from app.db.session import get_db
from app.main import app
from app.models.entities import BenchmarkRun, Organization, User, UserRole


def _admin(db, org):
    user = User(
        email=f"admin_{uuid.uuid4().hex[:8]}@test.com",
        full_name="Benchmark Admin",
        role=UserRole.ADMIN,
        organization_id=org.id,
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def test_benchmark_list_is_org_scoped(db, org):
    other = Organization(name="Other Benchmark Org")
    db.add(other)
    db.commit()
    db.refresh(other)

    db.add_all(
        [
            BenchmarkRun(organization_id=org.id, scenario_id="own", provider="mock", total_score=0.9),
            BenchmarkRun(organization_id=other.id, scenario_id="other", provider="mock", total_score=0.4),
            BenchmarkRun(scenario_id="legacy-unscoped", provider="mock", total_score=0.1),
        ]
    )
    db.commit()

    admin = _admin(db, org)
    app.dependency_overrides[get_current_user] = lambda: admin
    app.dependency_overrides[get_db] = lambda: db
    try:
        response = TestClient(app).get("/benchmarks")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    scenario_ids = [run["scenario_id"] for run in response.json()]
    assert scenario_ids == ["own"]
