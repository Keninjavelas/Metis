<div align="center">

# 🏗️ Metis
## The Autonomous Full-Stack Cloud Engineering Firm

*Engage a complete virtual cloud engineering organization—Architecture, Security, FinOps, and Platform SRE practices—from a single brief to validated, drift-governed infrastructure.*

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Python 3.11+](https://img.shields.io/badge/python-3.11%2B-blue.svg)](https://www.python.org/downloads/)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-black.svg)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.100%2B-009688.svg)](https://fastapi.tiangolo.com/)
[![Tests](https://img.shields.io/badge/backend%20tests-200%20passed-brightgreen.svg)](GATE_REPORT.md)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ed.svg)](docker-compose.yml)

</div>

---

> **🔒 Security Notice**  
> This repository contains no hardcoded secrets or API keys. All sensitive configuration must be provided via environment variables. See [`.env.example`](apps/api/.env.example) for a reference.

---

## 💡 What is Metis?

Architecting modern cloud infrastructure is notoriously slow, error-prone, and fragmented. Organizations spend weeks coordinating between solution architects, security specialists, FinOps teams, and DevOps engineers. Minor oversights in network topology, security policies, or resource sizing often lead to costly cloud drift, compliance violations, and budget overruns.

**Metis is the Autonomous Full-Stack Cloud Engineering Firm** built to let a solo founder or engineering team engage a complete virtual cloud organization end to end. From a single plain-text brief—or one-click enterprise engagement presets—Metis dispatches four specialized engineering practices (**Systems Architecture**, **Security & Compliance**, **FinOps & Cloud Economics**, and **Platform & SRE Delivery**) that debate architectural trade-offs in a live virtual boardroom, validate multi-cloud Terraform against real CLI tooling (`terraform validate -json`), simulate 10,000 Monte Carlo traffic-shock cost scenarios, record verifiable departmental sign-offs, and govern live cloud drift continuously.

The result is unprecedented engineering velocity: full-stack cloud architectures designed and signed off across all four practices in minutes rather than weeks, up to 40% reduction in cloud infrastructure costs, and continuous compliance and drift governance across AWS, Azure, GCP, and Kubernetes environments.

---

> **Watch the 2-Minute 1080p End-to-End Walkthrough:** [https://youtu.be/GOxasWRXdSo](https://youtu.be/GOxasWRXdSo)

## ⚡ Feature Highlights

Metis combines high-impact visual spectacle with deep, enterprise-grade validation:

### 🎭 The Spectacle
| Feature | Explanation | Value Proposition |
| :--- | :--- | :--- |
| **📟 Live Streaming Terminal** | Streams multi-agent orchestrator reasoning token-by-token via Server-Sent Events. | Provides 100% auditability into why every component was chosen. |
| **🏛️ Virtual Boardroom Debate** | Dedicated AI personas (Architect, Security, FinOps) critique the requirements and Chairperson synthesis persists constraints into `architecture`, `adrs`, and `delivery`. | Balances cost, security, and scalability with causal constraint lineage before code generation. |
| **🎨 Interactive Canvas** | Bidirectional React Flow topology editor with node add/remove, WebSocket mutation sync, cost/risk overlays, and live backend recalculation + Terraform validation. | Turns abstract code into a collaborative, verifiable system blueprint. |
| **🩹 Live Tool-Use Audit Trail** | Persists iterative `terraform validate -json` diagnostics, HCL patches, unified diffs, and Chairperson constraints per `WorkflowRun`. | Gives teams an auditable record of autonomous tool execution and remediation passes. |
| **👥 Live Collab Mode** | Real-time WebSocket synchronization with collaborator presence and avatars. | Allows multi-user Figma-style editing of live architecture graphs. |

### 🛡️ The Enterprise Core
| Feature | Explanation | Value Proposition |
| :--- | :--- | :--- |
| **🧮 Constraint Engine** | Dynamically selects patterns based on strict technical, business, and regulatory rules. | Eliminates LLM hallucinations through deterministic rule satisfaction. |
| **🩹 Self-Healing Terraform** | Runs a 3-iteration `validate -> diagnose -> patch -> re-validate` loop across **AWS, Azure, and GCP** backed by `terraform validate -json` and deterministic/LLM autofixers. | Produces syntactically valid, policy-hardened multi-cloud HCL before artifact bundling. |
| **📊 Monte Carlo Costing** | Simulates 10,000 traffic and egress scenarios weighted by cloud SKU unit pricing (`aws`, `azure`, `gcp`) across elastic compute vs. base storage (`p50`, `p90`, `p99`). | Prevents unexpected cloud bill surprises under peak traffic spikes. |
| **🛡️ Guardian Drift Detection** | Headless orchestrator continuously scans cloud baselines against git topology. | Detects unapproved manual cloud modifications and opens remediation PRs. |
| **🧭 Unified State Graph & Reverse Ingestion** | Maps `REQ → ADR → SVC → RISK → TF` lineage across 46 active backend services and imports AWS/Azure/GCP/HCL topologies into editable projects. | Delivers end-to-end architectural traceability and instant brownfield onboarding. |
| **🚀 5-Target Universal Deploy & Billing Portal** | Dispatches `aws`, `azure`, `gcp`, `kubernetes`, and `local` deployments plus multi-currency USD/EUR/INR billing, direct UPI QR + UTR verification, quotas, and Lemon Squeezy portal management. | Supports production multi-cloud rollouts and turnkey SaaS metering. |
| **🔒 Sentinel VPC Deployment** | Operates air-gapped within private VPCs with optional local Ollama LLM execution. | Ensures enterprise data and security specs never leave your network boundary. |

---

## 🚀 Experience the Magic in 60 Seconds

You can test-drive Metis immediately without setting up API keys or external services:

1. **Spin up the stack**:
   ```bash
   docker compose up -d --build
   ```
   > If image builds fail with `CERTIFICATE_VERIFY_FAILED` or `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, run `./scripts/build_docker.sh` first, then `docker compose up -d`.
2. **Access the Web Dashboard**: Open `http://localhost:3000` in your browser.
3. **Log in**: click **Demo workspace**, or use the seeded guest account `guest@metis.local` / `metis-guest`.
4. **Select a Demo Project**: Click on **SaaS Analytics Platform** or create a new project with a simple prompt like *"Build a high-availability e-commerce engine on AWS"*.
5. **Watch the Boardroom**: Observe the Live Streaming Terminal as the Architect, Security Lead, and FinOps personas debate security bounds and cost trade-offs.
6. **Interact & Deploy**: Explore the auto-generated Interactive Canvas, inspect cost estimates, then run the generated Terraform against AWS or choose **Simulation Mode** for a clearly labelled, no-cloud rehearsal.

---

## 🏛️ Architecture Overview: The 4 Pillars

Metis is architected on four foundational pillars designed to govern the full lifecycle of solution engineering:

```mermaid
flowchart TD
    User([User Brief / CLI / UI]) --> Core[Metis Orchestration Core]
    
    subgraph Pillar1 [Pillar 1: Validation Engine]
        NS[Network Topology Simulator]
        MC[Monte Carlo Cost Engine]
        CE[Compliance & Threat Scorer]
        TF[Self-Healing Terraform Sandbox]
    end

    subgraph Pillar2 [Pillar 2: Integration & State]
        USG[Unified Architecture Graph]
        IC[Incident Correlation Engine]
        PR[GitOps & Reverse PR Generator]
        GDD[Guardian Drift Detector]
    end

    subgraph Pillar3 [Pillar 3: Portability & CLI]
        CLI[Metis CLI Runner]
        VSC[VS Code Engine Extension]
        RBE[Instant Rollback Engine]
        BYOK[BYOK / Ollama Offline Provider]
    end

    subgraph Pillar4 [Pillar 4: Interactive UX]
        WSC[WebSocket Live Collab Hub]
        PMD[Live Presentation Mode]
        GDE[Metis Guide RAG Chat]
        SLK[Slack Approval Webhooks]
    end

    Core --> Pillar1
    Core --> Pillar2
    Core --> Pillar3
    Core --> Pillar4

    Pillar1 --> Artifacts[Deployable HCL / ADRs / PDF Reports / Mermaid Diagrams]
```

### Pillar Summary
- **Pillar 1: Validation** — Ensures network topology soundness, simulates 10,000 cost scenarios, scores security against PCI-DSS/SOC2/PSD2, and dry-runs HCL code.
- **Pillar 2: Integration** — Maintains unified state lineage, correlates cloud incidents, and generates reverse PRs for drift remediation.
- **Pillar 3: Portability** — Enables local CLI execution (`metis build`), VS Code extension integration, automated rollback scripts, and offline air-gapped LLM routing.
- **Pillar 4: UX** — Features live WebSocket multi-user editing, live project presentation mode, interactive guide chat with clickable citations, and Slack approval workflows.

---

## 🛠️ Getting Started (3 Paths)

Choose the setup path that best fits your environment:

### Path 1: Try the Live Demo (Instant)
- **URL**: `http://localhost:3000`
- **Credentials**: click **Demo workspace**, or use `guest@metis.local` / `metis-guest`
- Zero installation required when running docker compose or local dev setup.

### Path 2: Docker Compose (Recommended)
Run the entire stack (FastAPI Backend, Next.js Frontend, PostgreSQL, Redis) with a single command:
```bash
docker compose up -d --build
```
- Web Application: `http://localhost:3000`
- API Backend & Swagger Docs: `http://localhost:8000/docs`

If your network intercepts TLS (antivirus SSL scanning or a corporate proxy), image builds fail certificate verification. Build through the helper, which forwards your host root CA as a build-only secret that never enters an image layer, then start the prebuilt images:
```bash
./scripts/build_docker.sh
docker compose up -d
```

### Path 3: Local CLI & Development Setup
**1. Backend (FastAPI)**
```powershell
cd apps/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
python scripts/seed_guests.py
uvicorn app.main:app --reload --port 8000
```

**2. Frontend (Next.js)**
```powershell
cd apps/web
npm install
npm run dev
```

**3. CLI Execution**
```powershell
python cli.py build --brief "Build a resilient microservices banking backend on AWS with PostgreSQL and Redis"
```

> **Note on AI Providers:** By default, Metis runs in `LLM_PROVIDER=deterministic` mode, requiring zero external API keys. To connect live models, set your BYOK keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `GEMINI_API_KEY`) in `apps/api/.env` or via `/settings/providers`.

---

## 🛡️ Enterprise-Grade Governance

Metis is engineered from the ground up for security-conscious enterprise environments:

- **Sentinel VPC Deployment**: Run Metis entirely inside private AWS/Azure VPCs. All data remains inside your security perimeter; zero telemetry or prompt data is sent to external servers.
- **Team Settings & RBAC (`/settings/team`)**: Invite team members, assign role-based access control (`Admin`, `Member`, `Viewer`), and track org seat limits.
- **Guardian Settings & Drift Control (`/settings/guardian`)**: Schedule daily or weekly automated scans. Configure Slack webhooks and require manual engineer approval before PRs are created.
- **Compliance & Threat Benchmarking**: Built-in scorecards for PCI-DSS, SOC2, HIPAA, and PSD2 with automated STRIDE threat modeling.
- **Audit Lineage**: Immutable audit logging records all subscription changes, team invitations, and architecture updates.

---

## ⚖️ Metis vs. Traditional Tools

| Feature | ChatGPT / Claude | n8n / Zapier | Terraform / Pulumi | 🏗️ Metis |
| :--- | :---: | :---: | :---: | :---: |
| **Multi-Agent Boardroom Debate** | ❌ No | ❌ No | ❌ No | ✅ **Built-in** |
| **Deterministic Constraint Validation** | ❌ No | ❌ No | ❌ No | ✅ **Built-in** |
| **Monte Carlo Cost Simulation** | ❌ No | ❌ No | ❌ No | ✅ **Built-in** |
| **Self-Healing HCL Dry-Run** | ❌ No | ❌ No | ⚠️ Syntax only | ✅ **Automated** |
| **Continuous Guardian Drift Detection** | ❌ No | ❌ No | ❌ Manual Plan | ✅ **Automated** |
| **Live Multi-User Canvas Collab** | ❌ No | ❌ No | ❌ No | ✅ **Built-in** |
| **Air-gapped BYOK / Ollama Support** | ⚠️ Partial | ❌ No | N/A | ✅ **Native** |

---

## 💰 Pricing & Commercialization

Metis is committed to open-source software. The core deterministic engine is free forever.

| Tier | Price (USD / EUR / INR) | Highlights |
| :--- | :--- | :--- |
| **Free (Community)** | **\$0 / €0 / ₹0** | 10 Monte Carlo runs, 5 manual Guardian scans, local CLI, 1 seat. |
| **Pro** | **\$9 / €8 / ₹665 / mo** | 100 Monte Carlo runs, Daily Guardian, BYOK LLMs, 5 team seats. |
| **Team** | **\$29 / €27 / ₹2,375 / mo** | Unlimited Monte Carlo & Hourly Guardian, Slack approval webhooks, 15 team seats. |
| **Enterprise** | **Custom** | Sentinel VPC Agent, SSO / SAML, continuous Guardian, custom SLA, unlimited seats. |

> *"Stop paying for AI tokens. Pay for intelligence that prevents cloud disasters. From **\$9 / €8 / ₹665 per month**, with no hidden usage fees."*

Learn more on the `/pricing` page in the web dashboard.

---

## 👥 Community & Contributing

We welcome contributions from solution architects, DevOps engineers, and AI developers!

- 📖 **Documentation**: Explore `docs/architecture/overview.md` and `docs/pattern_library.md`.
- 🛠️ **Contributing Guide**: Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for environment setup and code guidelines.
- 🧪 **Gate Suite & Verification**: See [`GATE_REPORT.md`](GATE_REPORT.md) for the current verification matrix (`200 passed` in `apps/api`) and [`packages/schemas/`](packages/schemas) for canonical JSON contracts.
- 🎭 **End-to-End Suite**: Run `npm run test:e2e` to exercise auth, demo login, executive presentation replay, deploy simulation, and every top-level route in a real browser.
- ⭐ **Support the Project**: Star us on GitHub to support open-source AI engineering infrastructure!

---

## 🏆 The Vision

> *"Metis is the AI Engineering Operating System—validating network topology, simulating 10,000 cost scenarios, generating GitOps manifests, creating instant rollback scripts, running offline via CLI, streaming live collaboration, and routing intelligently to any model—all from a single brief."*

<div align="center">

### 🎬 Live End-to-End Walkthrough

<a href="docs/demo/metis-demo-1080p.mp4">
  <img src="docs/demo/metis-demo-preview.gif" alt="Metis 6-Act Live Demo Walkthrough" width="100%" />
</a>

*Click the walkthrough above to download or view the full 1080p MP4 (`docs/demo/metis-demo-1080p.mp4`).*

</div>
