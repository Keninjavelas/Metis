"""Database backup utility.

For local-first use: writes a compressed SQLite snapshot to settings.backup_dir.
For production: dumps PostgreSQL via pg_dump (requires the CLI tool to be on
PATH inside the container).

Usage:
    python scripts/backup.py
"""
from __future__ import annotations

import gzip
import os
import shutil
import subprocess
from datetime import UTC, datetime
from pathlib import Path

from app.core.config import settings


def _backup_sqlite(src: Path, dest: Path) -> int:
    dest.parent.mkdir(parents=True, exist_ok=True)
    # Use SQLite's VACUUM INTO for a clean snapshot.
    import sqlite3

    if not src.exists():
        raise FileNotFoundError(f"SQLite database not found: {src}")
    tmp = dest.with_suffix(dest.suffix + ".tmp")
    with sqlite3.connect(src) as conn:
        conn.execute("VACUUM INTO ?", (str(tmp),))
    # Compress with gzip
    with open(tmp, "rb") as f_in, gzip.open(dest, "wb") as f_out:
        shutil.copyfileobj(f_in, f_out)
    tmp.unlink(missing_ok=True)
    return dest.stat().st_size


def _backup_postgres(dest: Path) -> int:
    url = settings.database_url
    if not url.startswith("postgresql"):
        raise ValueError(f"Unexpected database URL: {url}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".tmp")
    env = os.environ.copy()
    env.setdefault("PGSSLMODE", "prefer")
    with open(tmp, "wb") as f:
        subprocess.run(
            ["pg_dump", "--no-owner", "--no-privileges", url],
            check=True,
            stdout=f,
            env=env,
        )
    with open(tmp, "rb") as f_in, gzip.open(dest, "wb") as f_out:
        shutil.copyfileobj(f_in, f_out)
    tmp.unlink(missing_ok=True)
    return dest.stat().st_size


def backup() -> Path:
    timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    db_url = settings.database_url
    if db_url.startswith("sqlite"):
        # Extract file path from sqlite:///./data/metis.db
        src = Path(db_url.replace("sqlite:///", "")).resolve()
        dest = settings.backup_directory / f"metis-{timestamp}.sqlite.gz"
        _backup_sqlite(src, dest)
    elif db_url.startswith("postgresql"):
        dest = settings.backup_directory / f"metis-{timestamp}.pgdump.gz"
        _backup_postgres(dest)
    else:
        raise ValueError(f"Unsupported database URL: {db_url}")
    return dest


if __name__ == "__main__":
    out = backup()
    print(f"Wrote {out}")
