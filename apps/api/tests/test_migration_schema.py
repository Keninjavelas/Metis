"""Guards that Alembic migrations create every table and column the ORM uses.

The production database is built exclusively from migrations, so a model added
without a matching revision only fails at runtime. This test renders the full
migration chain as offline PostgreSQL SQL and compares it to Base.metadata.
"""
from __future__ import annotations

import io
import re
from pathlib import Path

from alembic import command
from alembic.config import Config

from app.db.session import Base
from app.models import entities  # noqa: F401


def _offline_sql() -> str:
    api_root = Path(__file__).resolve().parents[1]
    config = Config()
    config.set_main_option("script_location", str(api_root / "alembic"))
    config.set_main_option(
        "sqlalchemy.url",
        "postgresql+psycopg://migration:check@localhost:5432/metis",
    )
    buffer = io.StringIO()
    config.output_buffer = buffer
    command.upgrade(config, "head", sql=True)
    return buffer.getvalue()


def test_migrations_cover_every_orm_table_and_column() -> None:
    sql = _offline_sql()

    created_tables: dict[str, set[str]] = {}
    for match in re.finditer(r"^CREATE TABLE (\w+) \(\n(.*?)^\);", sql, re.S | re.M):
        table = match.group(1)
        created_tables[table] = set(re.findall(r"^    (\w+) ", match.group(2), re.M))

    for match in re.finditer(r"^ALTER TABLE (\w+) ADD COLUMN (\w+)", sql, re.M):
        created_tables.setdefault(match.group(1), set()).add(match.group(2))

    missing_tables = sorted(set(Base.metadata.tables) - set(created_tables))
    assert not missing_tables, (
        "ORM tables have no Alembic migration: " + ", ".join(missing_tables)
    )

    missing_columns = {}
    for table_name, table in Base.metadata.tables.items():
        expected = {column.name for column in table.columns}
        absent = expected - created_tables.get(table_name, set())
        if absent:
            missing_columns[table_name] = sorted(absent)
    assert not missing_columns, (
        "ORM columns have no Alembic migration: "
        + ", ".join(f"{name}.{column}" for name, columns in missing_columns.items() for column in columns)
    )
