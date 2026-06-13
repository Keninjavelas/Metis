# Metis — Backup & Recovery

## What gets backed up

- **SQLite (local-first default)**: the single `.db` file under `apps/api/data/`.
- **PostgreSQL (Docker / production)**: full logical dump via `pg_dump`.

Generated artifacts (DOCX, PDF, PPTX, SVG, PNG) are stored under `apps/api/data/artifacts/` (or in MinIO when `ARTIFACT_STORAGE_MODE=minio`). These should be backed up separately via your blob storage lifecycle policy.

## Manual backup

```bash
cd apps/api
python scripts/backup.py
# -> writes data/backups/metis-<UTC-timestamp>.sqlite.gz
```

The default `BACKUP_DIR` is `./data/backups`. Override with the `BACKUP_DIR` env var.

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
        # keep 7 daily, 4 weekly, 6 monthly snapshots
        find /app/data/backups -name 'metis-*.sqlite.gz' -mtime +7 -delete;
        sleep 86400;
      done"
    volumes:
      - ./apps/api/data:/app/apps/api/data
    depends_on:
      - backend
    restart: unless-stopped
```

## Retention

- Daily snapshots: 7 days
- Weekly snapshots: 4 weeks
- Monthly snapshots: 6 months (7-year retention is the **Enterprise** tier default for audit logs, set in `TIER_LIMITS`)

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
