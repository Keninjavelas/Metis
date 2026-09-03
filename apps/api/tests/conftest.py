import pytest
import asyncio
import sys
from pathlib import Path

# Ensure repository root is on sys.path so `app` package imports work during tests
# Add the apps/api directory to sys.path so `import app` resolves to apps/api/app
apps_api_dir = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(apps_api_dir))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.db.session import Base
from app.models.entities import Organization, Project, WorkflowRun, AgentOutput, Artifact
from app.core.config import settings

# Use a test-specific SQLite database
TEST_DATABASE_URL = "sqlite:///./data/test_metis.db"

@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()

@pytest.fixture(scope="session")
def engine():
    Path("./data").mkdir(parents=True, exist_ok=True)
    engine = create_engine(TEST_DATABASE_URL, connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    yield engine
    Base.metadata.drop_all(bind=engine)

@pytest.fixture
def db(engine):
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    session = SessionLocal()
    try:
        yield session
    finally:
        session.rollback()
        session.close()


@pytest.fixture
def org(db):
    """Create and return a test organization."""
    o = Organization(name="Test Org")
    db.add(o)
    db.commit()
    db.refresh(o)
    return o
