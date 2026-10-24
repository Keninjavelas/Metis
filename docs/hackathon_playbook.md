# The Metis Hackathon Playbook: How to Win

This playbook is designed for the 5-minute final presentation stage. When you are on stage or sharing your screen, follow this exact sequence to demonstrate the "Spectacle Layer" of Metis. This narrative arc—from intelligent debate to seamless deployment—is proven to impress judges and stakeholders alike.

## The 5-Minute Presentation Sequence

### Step 1: The Setup (0:00 - 1:00)
- **Action**: Open the Metis project dashboard. Show the initial freeform business requirements.
- **Talking Point**: Explain that while most AI tools just give you a text summary, Metis acts as your entire Solution Engineering team. It transforms raw text into executable infrastructure.
- **Action**: Click the glowing **Run pipeline** button in the project workspace.

### Step 2: The Live Streaming Terminal (1:00 - 2:00)
- **Action**: Let the audience watch the hypnotic streaming terminal.
- **Talking Point**: Point out that they aren't looking at a loading spinner. They are watching the AI orchestrator think in real-time, pulling in context, evaluating constraints, and synthesizing the design token-by-token. This builds immediate trust.

### Step 3: The Virtual Boardroom Debate (2:00 - 3:00)
- **Action**: As the architecture stage begins, highlight the terminal output.
- **Talking Point**: Emphasize the multi-agent drama. Read out the conflicting opinions:
  - *"Notice how the Security Officer is demanding a zero-trust network boundary..."*
  - *"But the FinOps Analyst is pushing back because of the high cross-region data transfer costs."*
  - *"Finally, watch the Chairperson synthesize a compromise that balances both constraints."*
- **Impact**: This demonstrates that your AI isn't just answering a prompt; it's capable of complex reasoning, conflict resolution, and enterprise-grade trade-offs.

### Step 4: The Interactive Canvas (3:00 - 4:00)
- **Action**: When the pipeline completes, the workspace returns to the **Overview** tab. Open the **Artifacts** tab; `architecture.json` is selected by default and renders the **Interactive Architecture Canvas**.
- **Talking Point**: Move your mouse over the canvas. Click on a few nodes (like a database or an API gateway).
- **Impact**: Show that the architecture is not a static PDF. The glowing nodes, animated edges, and detailed tooltips (Cost, Risk Score, Responsibility) prove that the system understands the deep topography of the generated infrastructure.

### Step 5: The Universal Launchpad & Grand Finale (4:00 - 5:00)
- **Action**: Stay in the **Artifacts** tab and scroll to the **Universal Launchpad** in the right-hand column. Choose **Simulation Mode (no cloud calls)** and click **Launch to Simulation Mode**.
- **Talking Point**: Only AWS produces executable Terraform today; every other target replays a clearly labelled simulation, and the log lines are prefixed `[SIMULATION]`. That honesty is the point — no cloud credentials are used and no resources are created.
- **Action**: When the run completes, click **View Simulation Result** (or **View Deployment Summary** after a real AWS apply).
- **Impact**: The browser opens the **Success Screen**, displaying the final optimized cost and risk score. This is your "Ta-Da!" moment.

---

## Pro-Tips for the Demo
- **Fast path:** the login page's **Hackathon demo** button signs into the seeded workspace, creates a completed demo run, and auto-replays the streaming console. Use **Demo workspace** when you want the five seeded projects instead.
- **Set `SIMULATION_MODE_ENABLED=true` in the API environment for stage demos.** Every deploy target then replays a labelled simulation and never calls a cloud API, so bad venue Wi-Fi cannot break the finale. Leave it `false` (the default) to run real Terraform against AWS using the host's credentials.
- **Customize the Success Screen.** Before your pitch, open `apps/web/app/success/page.tsx` and tweak the theme colors or logos to match the specific hackathon's branding. Judges love personalized touches!
