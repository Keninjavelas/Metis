<div align="center">

# Metis

**AI-Native Solution Engineering Platform**

Metis is a local-first platform that transforms raw business requirements into production-ready architecture, risk assessments, compliance reviews, delivery planning, and executive artifacts—all within minutes.

</div>

---

## What is Metis?

Most AI products just answer questions. **Metis produces deliverables.**

It acts as your virtual Solution Architect, Business Analyst, Technical Consultant, Risk Reviewer, and Delivery Planner. Provide a simple project brief, and Metis autonomously orchestrates a multi-stage workflow to generate structured JSON data and beautiful physical artifacts (DOCX, PPTX, PDF, SVG, PNG, JSON, Mermaid).

---

## Capabilities

- **10-Stage Autonomous Pipeline** — Requirements, Architecture, Architecture Review, Alternatives, Cost Modeling, Threat Modeling, ADRs, Risks, Compliance, and Delivery Planning.
- **Metis Guide** — A grounded intelligence layer that *explains* and *navigates* the project artifacts. Never invents. Always cites the workspace.
- **Demo Mode** — Three pre-built, deterministic scenarios (FinTech, Healthcare, SaaS Analytics) that let a new user experience the full platform with **no API keys, no setup, no technical knowledge**.
- **Multi-Provider LLM** — OpenAI, Anthropic, Gemini, Ollama, or the local **Deterministic** fallback. Switch per organization.
- **Multi-Tenant Organizations** — Role-based access for Admins, Architects, Reviewers, and Viewers.
- **Rich Artifact Generation** — DOCX, PPTX, PDF, SVG, PNG, JSON, Mermaid diagrams, and zipped project bundles.
- **Local-First & Secure** — Runs entirely on your machine. No mandatory cloud sync, no forced telemetry.
- **Docker Ready** — One command to spin up the entire stack (FastAPI, Next.js, PostgreSQL, Redis, MinIO).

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

## Getting Started

### Option 1: Docker Compose (Recommended)

```powershell
docker compose up -d --build
```
- **Web Dashboard** — `http://localhost:3000`
- **API Server** — `http://localhost:8000`

### Option 2: Local Development

**Backend (FastAPI)**
```powershell
cd apps/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

**Frontend (Next.js)**
```powershell
cd apps/web
npm install
npm run dev
```

The default `LLM_PROVIDER=deterministic` setting in `.env` means you can run the full pipeline **without any API keys**.

---

## First-Time User Flow (No Setup)

1. Open `http://localhost:3000`.
2. Pick a **Demo Scenario** from the dashboard (FinTech, Healthcare, or SaaS Analytics).
3. Click **Launch Demo** — a full project is created and the 10-stage workflow runs end-to-end.
4. Explore the **Project Workspace**: architecture diagram, threat model, cost analysis, ADRs, and more.
5. Ask **Metis Guide** a question about any artifact. It will answer with citations.

No API keys, no manual data entry, no technical knowledge required.

---

## Documentation

| Document | Purpose |
| :--- | :--- |
| [docs/architecture/overview.md](file:///c:/Users/aryan/OneDrive/Desktop/Metis/docs/architecture/overview.md) | System architecture and component overview |
| [docs/pattern_library.md](file:///c:/Users/aryan/OneDrive/Desktop/Metis/docs/pattern_library.md) | Architecture patterns the deterministic provider can emit |
| [docs/traceability_rules.md](file:///c:/Users/aryan/OneDrive/Desktop/Metis/docs/traceability_rules.md) | Requirement → architecture → risk → compliance traceability rules |
| [docs/benchmark_corpus.md](file:///c:/Users/aryan/OneDrive/Desktop/Metis/docs/benchmark_corpus.md) | Evaluation corpus used by the benchmark runner |
| [docs/evaluation_rubrics.md](file:///c:/Users/aryan/OneDrive/Desktop/Metis/docs/evaluation_rubrics.md) | Scoring rubrics for agent quality |
| [docs/golden_outputs/](file:///c:/Users/aryan/OneDrive/Desktop/Metis/docs/golden_outputs) | Reference outputs used in regression checks |
| [PRODUCT_VISION.md](file:///c:/Users/aryan/OneDrive/Desktop/Metis/PRODUCT_VISION.md) | North-star product vision |
| [GATE_REPORT.md](file:///c:/Users/aryan/OneDrive/Desktop/Metis/GATE_REPORT.md) | Latest 7-gate test report |
| [apps/api/tests/README.md](file:///c:/Users/aryan/OneDrive/Desktop/Metis/apps/api/tests/README.md) | 7-Gate testing strategy in detail |

---

## Development & Testing

Metis uses a **7-Gate Testing Strategy** to ensure production readiness. See [apps/api/tests/README.md](file:///c:/Users/aryan/OneDrive/Desktop/Metis/apps/api/tests/README.md) for:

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
│   │   │   ├── services/        Domain services (llm, artifacts, demo_scenarios, ...)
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
