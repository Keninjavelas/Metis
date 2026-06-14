# System Architecture

Metis is an AI-Native Solution Engineering Workspace designed to translate raw business requirements into comprehensive architectural artifacts. 

The platform follows a modern, decoupled microservices architecture, leveraging Next.js for the frontend and FastAPI for the backend.

## Core Component Diagram

```mermaid
graph TD
    %% Users
    Client[Web Browser / Client]

    %% Frontend Layer
    subgraph Frontend [Next.js Web Client]
        UI[React UI Components]
        State[React Query / Context]
        AuthUI[NextAuth.js]
    end

    %% Backend Layer
    subgraph Backend [FastAPI Application]
        API[REST & WebSockets API]
        AuthAPI[OAuth & JWT Auth]
        LLM[AI Engine & Prompt Orchestrator]
        Trace[Traceability Engine]
    end

    %% Data & External Services
    subgraph Infrastructure [Data & External]
        DB[(Neon Serverless PostgreSQL)]
        Redis[(Redis Cache / Memory)]
        OpenAI[OpenAI / LLM Providers]
    end

    %% Connections
    Client -->|HTTPS| Frontend
    UI <--> State
    State <--> AuthUI

    Frontend -->|HTTPS / WSS| API
    AuthUI -->|Auth Callbacks| AuthAPI

    API <--> AuthAPI
    API <--> LLM
    API <--> Trace

    AuthAPI --> DB
    Trace --> DB
    Trace --> Redis
    
    LLM -->|API Calls| OpenAI
```

## Key Technologies
- **Frontend**: Next.js 15, React 19, Tailwind CSS, Lucide Icons, Framer Motion
- **Backend**: Python 3.13, FastAPI, SQLAlchemy (Async), Alembic, Pydantic
- **AI Integration**: OpenAI SDK, Custom Prompt Engineering Engine
- **Data**: PostgreSQL (via Neon Serverless), Redis for caching and transient session state
