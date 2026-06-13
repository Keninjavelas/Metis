# Metis Product Vision & V1 Launch

**Status**: OPEN SOURCE CORE PHASE
**Product Focus**: Open-source AI-native Solution Engineering Workspace

---

## Core Mission
Metis is an open-source platform that transforms business requirements into structured solution-engineering deliverables. It acts as a virtual **Solution Architect**, **Business Analyst**, **Risk Reviewer**, **Compliance Advisor**, and **Delivery Planner**. Users can bring their own API keys (BYOK), run everything locally, and utilize built-in Free/Pro/Team/Enterprise organizational tiering.

## MVP Status: COMPLETE Checklist
- [x] **Project Management**: Create projects, submit requirements.
- [x] **End-to-End Workflow**: Requirements -> Architecture -> Risk -> Compliance -> Planning.
- [x] **Professional Artifacts**: Generate and download PDF, DOCX, PPTX, SVG, PNG, ZIP.
- [x] **Traceability**: Visual lineage from requirements to implementation tasks.
- [x] **Workflow History**: Re-open and restore historical workflow snapshots.
- [x] **BYOK Architecture**: Securely use user-provided LLM keys (Gemini, OpenAI, etc.).
- [x] **Deterministic Fallback**: High-quality pattern-based output without an LLM.
- [ ] **Docker Readiness**: Verified containerized environment.
- [ ] **Real AI Quality**: One successful benchmark run with Gemini/OpenAI.

---

## Product Guardrails (DO NOT IMPLEMENT)
To protect the integrity of the platform, the following features are strictly **OUT OF SCOPE**:

1.  **General Chat**: No "Chat with AI" or open-ended assistants. Metis works through workflows.
2.  **Workflow Builder**: No drag-and-drop editor. Metis workflows are opinionated and fixed.
3.  **Automation Platform**: No ETL, infrastructure automation, or scheduled jobs. Metis is not n8n/Kestra.
4.  **Agent Platform**: No user-created agents or agent marketplaces. Agents are internal details.
5.  **Coding Assistant**: No code generation, IDE integrations, or software debugging.
6.  **SaaS/Billing**: No subscriptions or quotas for the MVP phase.

---

## Feature Evaluation Framework
Before adding any feature, it must satisfy at least one:
1.  Does this improve solution engineering quality?
2.  Does this improve architecture pattern accuracy?
3.  Does this improve requirements traceability?
4.  Does this improve compliance coverage?
5.  Does this improve professional artifact quality?

**If the answer to all is NO, the feature is REJECTED.**
