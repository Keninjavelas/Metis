<div align="center">

# Metis

**Automatically generate validated, compliance-ready cloud infrastructure from a simple project brief.**

[**Try the Live Demo**](https://web-five-silk-59.vercel.app/)

</div>

---

## Executive Summary

Architecture planning is traditionally slow, error-prone, and difficult to govern across enterprise environments. Metis automates this lifecycle using AI, guided by strict deterministic validation and constraint-satisfaction engines. By translating business requirements directly into executable infrastructure code and formal architecture decision records (ADRs), Metis accelerates delivery, reduces operational risk, and ensures compliance by design.

---

## Core Capabilities

### 1. Intelligent Architecture
- **10-Stage Autonomous Pipeline**: Run only the stages you need (Requirements, Architecture Pattern Engine, Architecture Review, Alternatives, Cost Modeling, Threat Modeling, ADRs, Risks, Compliance, and Delivery Planning).
- **Constraint-Satisfaction Engine**: Dynamically selects architectural patterns based on strict technical, business, and regulatory constraints rather than simple keyword matching.
- **Multi-Agent Constraint Validation**: Leverages a multi-agent framework to stress-test architectural choices. Dedicated personas evaluate proposals against competing priorities (e.g., cost, security, scalability) to synthesize optimal designs.
- **Automated ADR Generation**: Formalizes architecture decisions into documented records with one-click Jira integration to ensure traceable governance.

### 2. Security & Compliance
- **Self-Healing Infrastructure**: Proactively identifies security flaws in generated Terraform code. A dedicated remediation agent writes patches and heals vulnerabilities prior to deployment.
- **Automated Threat Modeling**: Conducts structured STRIDE and OWASP threat modeling on generated topologies to identify and mitigate risks.
- **Compliance Benchmarking**: Evaluates architectures against regulatory frameworks (PCI-DSS, SOC2, PSD2) and produces actionable compliance scorecards.

### 3. Execution Transparency & User Experience
- **Real-Time Execution Transparency via SSE**: Provides comprehensive auditability by streaming the orchestrator's decision-making process token-by-token.
- **Interactive Topologies**: Renders the finalized infrastructure blueprint as a dynamic, interactive React Flow canvas, exposing granular cost estimations and risk metrics per component.
- **Metis Guide**: A grounded intelligence layer that explains and navigates project artifacts. It operates with strict context constraints, ensuring it never hallucinates and always cites the workspace.
- **Rich Artifact Generation**: Automatically exports professional deliverables, including DOCX, PPTX, PDF, SVG, PNG, JSON, Mermaid diagrams, and zipped project bundles.

### 4. Cloud-Agnostic Deployment
- **Universal Launchpad**: Execute one-click deployments to your preferred cloud provider (AWS, Azure, GCP) or Kubernetes cluster without vendor lock-in.
- **Deployment Simulation**: Features a robust, deterministic simulation mode for evaluation and testing, safely streaming mocked deployment logs without requiring live cloud credentials.

---

## Enterprise Readiness

Metis is designed to operate securely within strict enterprise environments.

- **Data Privacy & BYOK**: Full BYOK (Bring Your Own Key) support ensures your data and infrastructure requirements remain private. For air-gapped or high-security environments, Metis fully supports local inference via Ollama. Data never leaves your infrastructure unless you choose a cloud LLM.
- **Built-In Enterprise Architecture**: Comes pre-configured with Free, Pro, Team, and Enterprise organization tiers to support full multi-tenancy, RBAC, SSO, and Governance natively in the codebase.
- **Regulatory Compliance**: Provides out-of-the-box scoring and architecture validation for strict regulatory frameworks, including PCI-DSS, SOC2, and ISO 27001.
- **Support & Services**: Commercial support, custom integrations, and professional services are available upon request for enterprise deployments.

---

## Getting Started

### Option 1: Docker Compose (Recommended)
Just run one command to get the full stack up and running with pre-seeded demo accounts and data.

```bash
docker compose up -d --build
```
- **Web Dashboard**: `http://localhost:3000`
- **API Server**: `http://localhost:8000`

### Option 2: Local Development

**Backend (FastAPI)**
```powershell
cd apps/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
python scripts/seed_guests.py
uvicorn app.main:app --reload --port 8000
```

**Frontend (Next.js)**
```powershell
cd apps/web
npm install
npm run dev
```

The default `LLM_PROVIDER=deterministic` setting in `.env` means you can run the full pipeline without any API keys.

### Option 3: Cloud Deployment (Vercel + Render + Neon)
Metis is designed to be easily deployed to modern serverless cloud providers. For full instructions on setting up the production environment, including database migrations and CI/CD, please refer to the [Deployment Architecture Guide](docs/DEPLOYMENT.md).

---

## First-Time User Flow (Zero Setup)

Thanks to automatic guest seeding and the deterministic architecture engine, you can explore Metis immediately after spinning it up:

1. Open `http://localhost:3000`.
2. Login with the auto-provisioned guest account:
   - **Email**: `guest-enterprise@metis.local` (or `guest-free@metis.local`)
   - **Password**: `metis-guest`
3. Click on one of the **Pre-seeded Demo Projects** (e.g. SaaS Analytics Platform).
4. Explore the **Project Workspace**: review the architecture diagram, threat model, cost analysis, ADRs, and more—all pre-generated using our "Golden Outputs" library.
5. Ask **Metis Guide** a question about any artifact. It will answer with citations.

No API keys, no manual data entry, no technical knowledge required.

---

## Documentation

| Document | Purpose |
| :--- | :--- |
| `docs/architecture/overview.md` | System architecture and component overview |
| `docs/pattern_library.md` | Architecture patterns the deterministic provider can emit |
| `docs/traceability_rules.md` | Requirement → architecture → risk → compliance traceability rules |
| `docs/benchmark_corpus.md` | Evaluation corpus used by the benchmark runner |
| `docs/evaluation_rubrics.md` | Scoring rubrics for agent quality |
| `docs/golden_outputs/` | Reference outputs used in regression checks |
| `PRODUCT_VISION.md` | North-star product vision |
| `GATE_REPORT.md` | Latest 7-gate test report |
| `apps/api/tests/README.md` | 7-Gate testing strategy in detail |

---

## System Architecture

```mermaid
flowchart LR
    A[Business Requirements] --> B(Requirements Agent)
    B --> C(Architecture Agent)
    C --> D(Architecture Review)
    C --> E(Alternatives Engine)
    C --> F(Cost Modeling)
    C --> G(Threat Modeling)
    C --> H(ADR Generator)
    D --> I(Risk Agent)
    I --> J(Compliance Agent)
    C --> K(Delivery Planner)

    K --> L{Artifact Generator}
    J --> L

    L --> M[JSON]
    L --> N[DOCX / PDF]
    L --> O[PPTX]
    L --> P[SVG / PNG / Mermaid]
```

---

## Tech Stack

- **Backend** — FastAPI (Python 3.13), SQLAlchemy, Alembic, Pydantic v2.
- **Frontend** — Next.js 15, React 19, TypeScript, TailwindCSS, shadcn/ui, TanStack Query, Zustand, Framer Motion.
- **Infrastructure** — PostgreSQL, Redis, MinIO (S3-compatible storage), Docker Compose.

---

## Development & Testing

Metis uses a **7-Gate Testing Strategy** to ensure production readiness. See [apps/api/tests/README.md](apps/api/tests/README.md) for:

- **Gate 1** — Foundation (DB & infrastructure)
- **Gate 2** — Workflow orchestration & resumption
- **Gate 3** — Provider LLM integration
- **Gate 4** — Agent quality (benchmark corpus & scoring)
- **Gate 5** — Traceability (lineage verification)
- **Gate 6** — Artifact generation & bundling
- **Gate 7** — End-to-end user journey

Run all gates:
```powershell
cd apps/api
.\.venv\Scripts\python.exe -m pytest tests/ -v
```

---

## Project Structure

```
Metis/
├── apps/
│   ├── api/                     FastAPI backend
│   │   ├── app/
│   │   │   ├── api/routes/      REST endpoints (projects, runs, artifacts, demo, guide, ...)
│   │   │   ├── services/        Domain services (llm, artifacts, demo_scenarios, personas, universal_deploy, ...)
│   │   │   ├── workflows/       Orchestrator
│   │   │   └── models/          SQLAlchemy entities
│   │   ├── scripts/             Operational scripts (benchmark_runner, run_demo_validation, ...)
│   │   └── tests/               7-gate test suite
│   └── web/                     Next.js 15 dashboard
│       ├── app/                 Pages (projects, reviews, decisions, threat-models, ...)
│       ├── components/          Shared UI
│       └── lib/                 API clients and types
├── docs/                        Reference documentation
├── data/                        Generated artifacts (gitignored)
└── docker-compose.yml           One-command stack
```

---

<div align="center">
<i>Built for Solution Architects who want to spend less time formatting slides and more time solving hard problems.</i>
</div>
