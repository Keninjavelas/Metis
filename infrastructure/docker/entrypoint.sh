#!/bin/bash
set -e

echo "Starting Metis API entrypoint..."

# Wait for DB to be ready (optional, but postgres healthcheck in compose usually handles this)

echo "Running Alembic migrations..."
alembic upgrade head

echo "Seeding guest accounts and demo data..."
python -m scripts.seed_guests

echo "Starting Uvicorn..."
exec "$@"
