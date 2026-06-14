# Deployment Architecture

Metis employs a modern, serverless cloud architecture leveraging best-in-class managed services across Vercel, Render, and Neon. This setup ensures high availability, zero-downtime deployments, and minimizes complex infrastructure overhead.

## CI/CD Pipeline & Deployment Strategy

```mermaid
graph TD
    %% Source Control
    Developer[Developer / GitHub]

    %% Vercel Platform (Frontend)
    subgraph Vercel [Vercel (Edge Network)]
        NextJS[Next.js Application]
    end

    %% Render Platform (Backend)
    subgraph Render [Render (Web Service)]
        FastAPI[FastAPI AI Engine]
    end

    %% Database Provider
    subgraph Neon [Neon.tech]
        PostgreSQL[(Serverless PostgreSQL)]
    end

    %% CI/CD Flows
    Developer -->|Git Push| Vercel
    Developer -->|Git Push| Render

    %% Runtime Flows
    NextJS -->|API Requests| FastAPI
    FastAPI -->|SQL Queries| PostgreSQL
```

## Infrastructure Components

### 1. Frontend (Vercel)
- **Role**: Hosts the React 19 / Next.js 15 web application.
- **Why Vercel?**: Provides out-of-the-box global edge caching, seamless preview environments for pull requests, and automated SSL provisioning.

### 2. Backend (Render)
- **Role**: Hosts the Python/FastAPI AI orchestration engine via Docker.
- **Why Render?**: Render natively builds and deploys web services directly from our `api.Dockerfile`. It provides an extremely straightforward developer experience without the complexity of managing cloud infrastructure, while still auto-scaling based on traffic.

### 3. Database (Neon Serverless Postgres)
- **Role**: Primary relational data store for users, organizations, projects, and architecture outputs.
- **Why Neon?**: Serverless architecture means compute automatically scales based on load and spins down during inactivity. Branching capabilities allow for isolated testing environments during CI/CD.

### 4. CI/CD (GitHub Integrations)
- Both Vercel and Render are connected directly to the GitHub repository. Pushing to the `main` branch automatically triggers new builds and rolls them out seamlessly.
