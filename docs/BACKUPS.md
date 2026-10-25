# Metis — Backup & Recovery

## What gets backed up

- **SQLite (local-first default)**: the single `.db` file under `apps/api/data/`.
- **PostgreSQL (Docker / production)**: full logical dump via `pg_dump`.

Generated artifacts (DOCX, PDF, PPTX, SVG, PNG) are stored under `apps/api/data/artifacts/` (or in MinIO when `ARTIFACT_STORAGE_MODE=minio`). These should be backed up separately via your blob storage lifecycle policy.

## Manual backup

```bash
cd apps/api
python scripts/backup.py
# PostgreSQL -> writes data/backups/metis-<UTC-timestamp>.pgdump.gz
# SQLite     -> writes data/backups/metis-<UTC-timestamp>.sqlite.gz
```

The default `BACKUP_DIR` is `./data/backups`. Override with the `BACKUP_DIR`
env var. The API container installs `postgresql-client`, so `pg_dump` is
available inside the deployed image.

For production PostgreSQL, the database is hosted on Neon. Its free plan keeps a
6-hour restore history; verify the current window in the Neon console. Logical
dumps from `scripts/backup.py` remain the portable backup and are the only copy
you control, especially because free Render services lose `/tmp` on restart.

## Automated daily backup (cron)

```cron
# /etc/cron.d/metis-backup
0 3 * * * metis cd /opt/metis/apps/api && /opt/metis/.venv/bin/python scripts/backup.py
```

For Docker deployments, add a sibling service to `docker-compose.yml`:

```yaml
  backup:
    build:
      context: .
      dockerfile: infrastructure/docker/api.Dockerfile
    command: >
      sh -c "while true; do
        python scripts/backup.py;
        find /app/apps/api/data/backups -name 'metis-*' -mtime +7 -delete;
        sleep 86400;
      done"
    volumes:
      - ./apps/api/data:/app/apps/api/data
    depends_on:
      - backend
    restart: unless-stopped
```

On Render, `BACKUP_DIR=/tmp/metis-backups` is wiped whenever the free instance
restarts, so upload dumps to external object storage (or move the API to a paid
plan with a persistent disk) if the backup must survive. Render does not schedule
this script automatically; choose one of:

- a Render cron job that writes to durable object storage,
- an external scheduler that runs the job and uploads the dump, or
- Neon's built-in restore window for routine recovery.

## Retention

The sample cron keeps 7 daily snapshots. Longer weekly/monthly retention is not
automated by `backup.py`; archive snapshots to object storage with a lifecycle
policy if you need 4-week or 6-month retention. Enterprise audit-log retention
(7 years) is a separate product setting in `TIER_LIMITS`.

## Restore

### SQLite

```bash
gunzip -c metis-YYYYMMDDTHHMMSSZ.sqlite.gz > data/metis.db
# start the app; init_db() will apply any pending migrations on top
```

### PostgreSQL

```bash
gunzip -c metis-YYYYMMDDTHHMMSSZ.pgdump.gz | psql "$DATABASE_URL"
```

## Recovery checklist

1. Stop the API service.
2. Move the current database aside (`mv data/metis.db data/metis.db.broken`).
3. Restore from the most recent verified snapshot.
4. Apply any pending Alembic migrations: `alembic upgrade head`.
5. Start the API and run the smoke test: `curl http://localhost:8000/ready`.
6. Open the audit log to confirm there are no gaps in the window since the snapshot.

## Verifying backups

Restore to a scratch database and run a count query:

```bash
sqlite3 data/metis.db "select count(*) from audit_events;"
```

If the count is reasonable, the snapshot is consistent.
