# Metis Architecture Overview

Metis is organized as a local-first monorepo with a Next.js frontend and a FastAPI backend.

## Workflow

1. A user creates a project from freeform text or a document upload.
2. The backend normalizes the source into a canonical requirement brief.
3. The workflow orchestrator runs five stages:
   - Requirement extraction
   - Architecture design
   - Risk analysis
   - Compliance review
   - Delivery planning
4. The artifact generator converts structured outputs into downloadable assets.

## Storage

- PostgreSQL stores projects, workflow runs, agent outputs, and artifact metadata.
- Redis backs Celery jobs and can also support transient caching.
- MinIO stores generated artifacts for the Docker stack.
- Local filesystem storage remains available for non-container development.

## Provider strategy

The LLM layer is configuration-driven. The deterministic provider is the default and allows the MVP to run locally even when external model credentials are absent.
