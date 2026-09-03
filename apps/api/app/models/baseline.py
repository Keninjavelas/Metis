from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import JSON

from app.db.session import Base


def new_id() -> str:
    return str(uuid4())


class BaselineSnapshot(Base):
    __tablename__ = "scan_baselines"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), index=True)
    cloud_provider: Mapped[str] = mapped_column(String(40), index=True)
    snapshot_checksum: Mapped[str] = mapped_column(String(64), index=True)
    full_state_hash: Mapped[str] = mapped_column(String(64), index=True)
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), index=True)
    state_snapshot: Mapped[dict] = mapped_column(JSON)

    project = relationship("Project")
