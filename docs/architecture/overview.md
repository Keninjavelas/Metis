# Metis Architecture Overview

Metis is organized as a local-first monorepo with a Next.js frontend and a FastAPI backend.

## Workflow

1. A user creates a project from freeform text or a document upload.
2. The backend normalizes the source into a canonical requirement brief.
3. The workflow orchestrator runs composable stages (user-selectable):
   - Requirements extraction
   - Pattern selection (constraint-satisfaction engine)
   - Architecture design
   - Architecture review
   - Alternatives analysis
   - Cost modeling
   - Threat modeling
   - ADR generation
   - Risk assessment
   - Compliance analysis
   - Delivery planning
4. The artifact generator converts structured outputs into downloadable assets, including executable Terraform code.

## The Spectacle Layer (User Experience)

To transform the pipeline execution into an engaging experience, Metis employs a **Spectacle Layer** wrapped around the traditional 11-stage pipeline via the `StreamingOrchestrator`:
- **Live Streaming Brain**: Real-time server-sent events (SSE) stream the AI's thoughts and tokens directly to the UI, providing transparency and building trust.
- **Virtual Boardroom Debate**: During the architecture stage, multiple AI personas (Architect, Security Officer, FinOps Analyst) are invoked to debate the architecture's constraints and trade-offs. Their raw, passionate arguments are streamed live before a neutral "Chairperson" synthesizes their outputs into a final architecture decision.
- **Interactive Architecture Canvas**: The generated architecture is rendered as a dynamic, interactive React Flow canvas.
- **Universal Launchpad**: Runs the generated Terraform against AWS, and offers explicitly labelled simulation targets that never call a cloud API. A failed real apply is reported as a failure instead of being disguised as a simulation.

## Storage

- PostgreSQL stores projects, workflow runs, agent outputs, and artifact metadata.
- Redis backs Celery jobs and can also support transient caching.
- MinIO stores generated artifacts for the Docker stack.
- Local filesystem storage remains available for non-container development.

## Provider strategy

The LLM layer is configuration-driven. OpenAI is the default provider for genuine AI-powered architecture generation. The constraint-satisfaction pattern engine provides intelligent fallback and can operate without external LLM credentials for evaluation purposes. Users can also configure Anthropic, Gemini, or Ollama for local inference.
