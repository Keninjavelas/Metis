<div align="center">

# Metis

**AI-Native Solution Engineering Platform**

Metis is a local-first platform that transforms raw business requirements into production-ready architecture, risk assessments, compliance reviews, delivery planning, and executive artifacts—all within minutes.

</div>

---

## 🚀 The Vision

Most AI products just answer questions. **Metis produces deliverables.** 

It acts as your virtual Solution Architect, Business Analyst, Technical Consultant, Risk Reviewer, and Delivery Planner. Provide a simple project brief, and Metis autonomously orchestrates a multi-stage workflow to generate structured JSON data and beautiful physical artifacts.

---

## ✨ Features

- 🧠 **5-Stage Autonomous Pipeline**: Automatically extracts Requirements, designs Architecture, assesses Risk, evaluates Compliance (PCI DSS / SOC2), and builds a Delivery Plan.
- 📄 **Rich Artifact Generation**: Automatically exports deliverables as `.docx`, `.pptx`, `.pdf`, `.json`, `.svg`, `.png`, and `.mmd`.
- 🔌 **Provider Agnostic**: Switch seamlessly between OpenAI, Anthropic, Gemini, Ollama, or a local Deterministic fallback.
- 🔒 **Local-First & Secure**: Runs entirely on your machine. No mandatory cloud sync, no forced telemetry.
- 📦 **Docker Ready**: One command to spin up the entire stack (FastAPI, Next.js, PostgreSQL, Redis, MinIO).

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    A[Business Requirements] --> B(Requirements Agent)
    B --> C(Architecture Agent)
    C --> D(Risk Agent)
    C --> E(Delivery Agent)
    D --> F(Compliance Agent)
    
    F --> G{Artifact Generator}
    E --> G
    
    G --> H[JSON]
    G --> I[DOCX / PDF]
    G --> J[PPTX]
    G --> K[SVG / PNG]
```

## 🛠️ Tech Stack

- **Backend**: FastAPI (Python 3.13), SQLAlchemy, Alembic, Celery.
- **Frontend**: Next.js 15, TypeScript, TailwindCSS, shadcn/ui.
- **Infrastructure**: PostgreSQL, Redis, MinIO (S3-compatible storage), Docker.

---

## 💻 Getting Started

### Option 1: Docker Compose (Recommended)

The easiest way to run Metis is via Docker. Ensure Docker Desktop is running, then execute:

```powershell
docker compose up -d --build
```
- **Web Dashboard**: `http://localhost:3000`
- **API Server**: `http://localhost:8000`

### Option 2: Local Development

If you prefer to run the services locally without Docker:

**1. Backend (FastAPI)**
```powershell
cd apps/api
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

**2. Frontend (Next.js)**
```powershell
cd apps/web
npm install
npm run dev
```

---

<div align="center">
<i>Built for Solution Architects who want to spend less time formatting slides and more time solving hard problems.</i>
</div>
