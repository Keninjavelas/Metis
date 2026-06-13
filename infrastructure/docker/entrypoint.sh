#!/bin/bash
set -e

echo "Starting Metis API entrypoint..."

# Wait for DB to be ready (optional, but postgres healthcheck in compose usually handles this)

echo "Running Alembic migrations..."
alembic upgrade head

echo "Seeding guest accounts and demo data..."
python scripts/seed_guests.py

echo "Starting Uvicorn..."
exec "$@"
