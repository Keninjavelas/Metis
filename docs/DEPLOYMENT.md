# Deployment Architecture

Metis employs a modern, serverless cloud architecture leveraging best-in-class managed services across Vercel, Google Cloud Platform (GCP), and Neon. This setup ensures high availability, zero-downtime deployments, and effectively zero baseline infrastructure costs.

## CI/CD Pipeline & Deployment Strategy

```mermaid
graph TD
    %% Source Control
    Developer[Developer / GitHub]

    %% Vercel Platform (Frontend)
    subgraph Vercel [Vercel (Edge Network)]
        NextJS[Next.js Application]
    end

    %% Google Cloud Platform (Backend)
    subgraph GCP [Google Cloud Platform]
        CloudBuild[Cloud Build CI/CD]
        ArtifactRegistry[Artifact Registry]
        CloudRun[Cloud Run - Serverless Containers]
    end

    %% Database Provider
    subgraph Neon [Neon.tech]
        PostgreSQL[(Serverless PostgreSQL)]
    end

    %% CI/CD Flows
    Developer -->|Git Push| Vercel
    Developer -->|Git Push| CloudBuild
    
    CloudBuild -->|Build & Push Docker Image| ArtifactRegistry
    ArtifactRegistry -->|Deploy Container| CloudRun

    %% Runtime Flows
    NextJS -->|API Requests| CloudRun
    CloudRun -->|SQL Queries| PostgreSQL
```

## Infrastructure Components

### 1. Frontend (Vercel)
- **Role**: Hosts the React 19 / Next.js 15 web application.
- **Why Vercel?**: Provides out-of-the-box global edge caching, seamless preview environments for pull requests, and automated SSL provisioning.

### 2. Backend (Google Cloud Run)
- **Role**: Hosts the Python/FastAPI AI orchestration engine.
- **Why Cloud Run?**: Since the backend requires heavier computational tasks (orchestrating LLM calls and complex prompt chains), Cloud Run provides a scalable, stateless container environment that scales to zero when idle, minimizing costs while retaining enterprise-grade reliability.

### 3. Database (Neon Serverless Postgres)
- **Role**: Primary relational data store for users, organizations, projects, and architecture outputs.
- **Why Neon?**: Serverless architecture means compute automatically scales based on load and spins down during inactivity. Branching capabilities allow for isolated testing environments during CI/CD.

### 4. CI/CD (Google Cloud Build & Vercel)
- Both the frontend and backend utilize automated GitHub triggers. Merges to the `main` branch automatically build and deploy to production within minutes.
