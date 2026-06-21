# The Metis Hackathon Playbook: How to Win

This playbook is designed for the 5-minute final presentation stage. When you are on stage or sharing your screen, follow this exact sequence to demonstrate the "Spectacle Layer" of Metis. This narrative arc—from intelligent debate to seamless deployment—is proven to impress judges and stakeholders alike.

## The 5-Minute Presentation Sequence

### Step 1: The Setup (0:00 - 1:00)
- **Action**: Open the Metis project dashboard. Show the initial freeform business requirements.
- **Talking Point**: Explain that while most AI tools just give you a text summary, Metis acts as your entire Solution Engineering team. It transforms raw text into executable infrastructure.
- **Action**: Click the glowing **Run Pipeline** button.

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
- **Action**: When the pipeline completes, the UI will automatically drop you into the Delivery tab, revealing the **Interactive Architecture Canvas**.
- **Talking Point**: Move your mouse over the canvas. Click on a few nodes (like a database or an API gateway).
- **Impact**: Show that the architecture is not a static PDF. The glowing nodes, animated edges, and detailed tooltips (Cost, Risk Score, Responsibility) prove that the system understands the deep topography of the generated infrastructure.

### Step 5: The Universal Launchpad & Grand Finale (4:00 - 5:00)
- **Action**: Navigate to the Deploy Panel on the right. Point out the zero-vendor-lock-in multi-cloud dropdown. Select your target cloud (or Simulation Mode) and click **Deploy**.
- **Talking Point**: As the Terraform logs stream in, explain that Metis doesn't just draw pictures; it writes self-healing, executable code. 
- **Action**: When the deploy completes, click the **View Live App** button.
- **Impact**: The browser will redirect to the **Success Screen**, displaying the final optimized cost and risk score. This is your "Ta-Da!" moment.

---

## Pro-Tips for the Demo
- **Always keep `SIMULATION_MODE_ENABLED=true` in your `.env`.** Live cloud APIs can be slow, and hackathon Wi-Fi is notoriously bad. The simulation fallback guarantees a flawless, cinematic experience every single time.
- **Customize the Success Screen.** Before your pitch, open `apps/web/app/success/page.tsx` and tweak the theme colors or logos to match the specific hackathon's branding. Judges love personalized touches!
