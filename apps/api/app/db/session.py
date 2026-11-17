import logging
from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings

logger = logging.getLogger(__name__)

FALLBACK_SQLITE_URL = "sqlite:///./metis_fallback.db"


class Base(DeclarativeBase):
    pass


def normalize_db_url(raw_url: str) -> str:
    if raw_url.startswith("postgresql://"):
        return raw_url.replace("postgresql://", "postgresql+psycopg://", 1)
    if raw_url.startswith("postgres://"):
        return raw_url.replace("postgres://", "postgresql+psycopg://", 1)
    return raw_url


def _build_engine(url: str):
    normalized = normalize_db_url(url)
    connect_args = {"check_same_thread": False} if normalized.startswith("sqlite") else {}
    return create_engine(normalized, future=True, connect_args=connect_args)


db_url = normalize_db_url(settings.database_url)
engine = _build_engine(db_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    global engine, db_url
    from app.models import entities  # noqa: F401

    current_url = normalize_db_url(settings.database_url)
    if current_url != db_url:
        db_url = current_url
        engine = _build_engine(db_url)
        SessionLocal.configure(bind=engine)

    if db_url.startswith("sqlite:///"):
        sqlite_path = db_url.replace("sqlite:///", "", 1)
        if sqlite_path and sqlite_path != ":memory:":
            Path(sqlite_path).parent.mkdir(parents=True, exist_ok=True)
    settings.artifact_directory.mkdir(parents=True, exist_ok=True)

    try:
        Base.metadata.create_all(bind=engine)
    except OperationalError as exc:
        logger.warning(
            "Primary database unreachable (%s). Falling back to local SQLite (%s).",
            exc,
            FALLBACK_SQLITE_URL,
        )
        db_url = FALLBACK_SQLITE_URL
        settings.database_url = FALLBACK_SQLITE_URL
        engine = create_engine(
            FALLBACK_SQLITE_URL,
            future=True,
            connect_args={"check_same_thread": False},
        )
        SessionLocal.configure(bind=engine)
        Base.metadata.create_all(bind=engine)
