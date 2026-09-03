# Getting Started with Metis

Welcome to **Metis** — the AI-native Architecture & Infrastructure Platform.

---

## ⚡ Quickstart (5 Minutes)

### Prerequisites
- Python 3.11+
- Node.js 18+
- Docker & Docker Compose (optional for local Redis/Postgres)

### 1. Clone & Set Up Environment
```bash
git clone https://github.com/metis-ai/metis.git
cd metis

# Backend Setup
cd apps/api
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env

# Frontend Setup
cd ../web
npm install
cp .env.example .env.local
```

### 2. Start Local Development Servers
```bash
# Terminal 1: Backend API (FastAPI)
cd apps/api
uvicorn app.main:app --reload --port 8000

# Terminal 2: Frontend App (Next.js)
cd apps/web
npm run dev
```

Visit `http://localhost:3000` in your browser. Demo login: `email: a`, `password: a`.

---

## 🛠️ Offline CLI Usage

Run architecture generation entirely offline via the CLI:

```bash
python cli.py build --brief "Build a high-throughput payment processing engine with PCI-DSS compliance on AWS" --out ./metis_output.json
```
