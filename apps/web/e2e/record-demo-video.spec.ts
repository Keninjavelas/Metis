import { expect, test, type Locator, type Page } from '@playwright/test';

test.skip(
  Boolean(process.env.CI && !process.env.RECORD_DEMO),
  'Skip 1080p demo video recording in CI unless RECORD_DEMO=1',
);

test.use({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
});

const DIRECTOR_INIT_SCRIPT = () => {
  const ensureElements = () => {
    if (!document.body) return;

    if (!document.getElementById('metis-director-styles')) {
      const style = document.createElement('style');
      style.id = 'metis-director-styles';
      style.textContent = `
        #metis-demo-cursor {
          position: fixed;
          top: 0;
          left: 0;
          width: 28px;
          height: 28px;
          margin-left: -6px;
          margin-top: -4px;
          z-index: 2147483647;
          pointer-events: none;
          transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
          filter: drop-shadow(0 4px 12px rgba(255, 94, 70, 0.65));
        }
        #metis-demo-ripple {
          position: fixed;
          top: 0;
          left: 0;
          width: 44px;
          height: 44px;
          margin-left: -22px;
          margin-top: -22px;
          border-radius: 9999px;
          border: 2.5px solid #ff5e46;
          background: rgba(255, 94, 70, 0.22);
          z-index: 2147483646;
          pointer-events: none;
          opacity: 0;
          transform: translate(960px, 540px) scale(0.3);
        }
        @keyframes metisRippleAnim {
          0% { opacity: 0.95; transform: var(--ripple-pos) scale(0.35); }
          100% { opacity: 0; transform: var(--ripple-pos) scale(1.85); }
        }
        .metis-ripple-active {
          animation: metisRippleAnim 0.55s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        #metis-director-hud {
          position: fixed;
          left: 50%;
          bottom: 32px;
          transform: translateX(-50%);
          z-index: 2147483647;
          pointer-events: none;
          min-width: 680px;
          max-width: 1120px;
          padding: 14px 28px;
          border-radius: 20px;
          background: rgba(12, 11, 10, 0.88);
          border: 1px solid rgba(255, 94, 70, 0.45);
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.68), 0 0 24px rgba(255, 94, 70, 0.18);
          backdrop-filter: blur(16px);
          color: #f4efe6;
          font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
          transition: opacity 0.28s ease, transform 0.28s ease;
        }
        #metis-hud-badge {
          display: inline-block;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          color: #ff6b52;
          background: rgba(255, 94, 70, 0.14);
          border: 1px solid rgba(255, 94, 70, 0.35);
          padding: 3px 10px;
          border-radius: 9999px;
          margin-bottom: 6px;
        }
        #metis-hud-headline {
          font-size: 19px;
          font-weight: 700;
          letter-spacing: -0.01em;
          color: #ffffff;
          line-height: 1.25;
        }
        #metis-hud-subtext {
          margin-top: 3px;
          font-size: 13px;
          color: #c8bfb2;
          line-height: 1.35;
        }
      `;
      document.head.appendChild(style);
    }

    if (!document.getElementById('metis-demo-ripple')) {
      const ripple = document.createElement('div');
      ripple.id = 'metis-demo-ripple';
      document.body.appendChild(ripple);
    }

    if (!document.getElementById('metis-demo-cursor')) {
      const cursor = document.createElement('div');
      cursor.id = 'metis-demo-cursor';
      cursor.style.transform = 'translate(960px, 540px)';
      cursor.innerHTML = `
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M5 3L23 13.5L14.5 16L10.5 24.5L5 3Z" fill="#FF5E46" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/>
        </svg>
      `;
      document.body.appendChild(cursor);
    }

    if (!document.getElementById('metis-director-hud')) {
      const hud = document.createElement('div');
      hud.id = 'metis-director-hud';
      hud.innerHTML = `
        <div id="metis-hud-badge">METIS • AUTONOMOUS CLOUD ENGINEERING FIRM</div>
        <div id="metis-hud-headline">Initializing Autonomous Full-Stack Engineering Studio</div>
        <div id="metis-hud-subtext">Architecture, Security, FinOps &amp; Platform SRE practices working in concert</div>
      `;
      document.body.appendChild(hud);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureElements);
  } else {
    ensureElements();
  }
};

async function ensureOverlay(page: Page): Promise<void> {
  await page.evaluate(DIRECTOR_INIT_SCRIPT);
}

async function setChapter(
  page: Page,
  badge: string,
  headline: string,
  subtext: string,
  holdMs = 1100,
): Promise<void> {
  await ensureOverlay(page);
  await page.evaluate(
    ({ b, h, s }) => {
      const hud = document.getElementById('metis-director-hud');
      const badgeEl = document.getElementById('metis-hud-badge');
      const headEl = document.getElementById('metis-hud-headline');
      const subEl = document.getElementById('metis-hud-subtext');
      if (hud && badgeEl && headEl && subEl) {
        hud.style.opacity = '0.35';
        badgeEl.textContent = b;
        headEl.textContent = h;
        subEl.textContent = s;
        requestAnimationFrame(() => {
          hud.style.opacity = '1';
        });
      }
    },
    { b: badge, h: headline, s: subtext },
  );
  if (holdMs > 0) {
    await page.waitForTimeout(holdMs);
  }
}

async function moveCursorToBox(page: Page, x: number, y: number): Promise<void> {
  await ensureOverlay(page);
  await page.evaluate(
    ({ targetX, targetY }) => {
      const cursor = document.getElementById('metis-demo-cursor');
      if (cursor) {
        cursor.style.transform = `translate(${Math.round(targetX)}px, ${Math.round(targetY)}px)`;
      }
    },
    { targetX: x, targetY: y },
  );
  await page.waitForTimeout(370);
}

async function triggerClickRipple(page: Page, x: number, y: number): Promise<void> {
  await page.evaluate(
    ({ targetX, targetY }) => {
      const ripple = document.getElementById('metis-demo-ripple');
      if (ripple) {
        ripple.style.setProperty(
          '--ripple-pos',
          `translate(${Math.round(targetX)}px, ${Math.round(targetY)}px)`,
        );
        ripple.classList.remove('metis-ripple-active');
        void ripple.offsetWidth;
        ripple.classList.add('metis-ripple-active');
      }
    },
    { targetX: x, targetY: y },
  );
}

async function demoMoveAndClick(
  page: Page,
  locator: Locator,
  pauseMs = 650,
): Promise<void> {
  await locator.first().waitFor({ state: 'visible', timeout: 30_000 });
  await locator.first().scrollIntoViewIfNeeded().catch(() => undefined);
  const box = await locator.first().boundingBox();
  if (box) {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await moveCursorToBox(page, cx, cy);
    await triggerClickRipple(page, cx, cy);
  }
  await locator.first().click({ force: true });
  if (pauseMs > 0) {
    await page.waitForTimeout(pauseMs);
  }
}

async function demoType(
  page: Page,
  locator: Locator,
  text: string,
  delayMs = 20,
): Promise<void> {
  await locator.first().waitFor({ state: 'visible', timeout: 30_000 });
  await locator.first().scrollIntoViewIfNeeded().catch(() => undefined);
  const box = await locator.first().boundingBox();
  if (box) {
    const cx = box.x + Math.min(box.width / 2, 140);
    const cy = box.y + Math.min(box.height / 2, 28);
    await moveCursorToBox(page, cx, cy);
    await triggerClickRipple(page, cx, cy);
  }
  await locator.first().click({ force: true });
  await locator.first().fill('');
  await locator.first().pressSequentially(text, { delay: delayMs });
  await page.waitForTimeout(450);
}

test.describe('Metis 1080p Studio Demo Video Recorder', () => {
  test('record 6-act 1080p walkthrough with Director HUD and animated cursor', async ({
    browser,
  }) => {
    test.setTimeout(300_000);

    const context = await browser.newContext({
      baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
      recordVideo: {
        dir: 'demo-recordings/',
        size: { width: 1920, height: 1080 },
      },
    });

    await context.addInitScript(DIRECTOR_INIT_SCRIPT);
    const page = await context.newPage();

    // =========================================================================
    // ACT 1: Dashboard, Enterprise Presets & Tier-0 Prompt Refinery (0:00–0:22)
    // =========================================================================
    await page.goto('/login', { waitUntil: 'networkidle' });
    await setChapter(
      page,
      'ACT 1 OF 6 • AUTONOMOUS FIRM INTAKE',
      'One-Click Enterprise Engagements & Tier-0 Prompt Refinery',
      'Pre-loading cloud target & compliance controls before refining architectural constraints',
      1400,
    );

    await demoMoveAndClick(page, page.getByRole('button', { name: 'Demo workspace' }), 1400);
    await page.waitForURL((url) => url.pathname === '/', { timeout: 30_000 });
    await page.waitForLoadState('networkidle');
    await ensureOverlay(page);
    await page.waitForTimeout(1100);

    await demoMoveAndClick(page, page.getByRole('button', { name: /New project/i }), 900);

    // Click the "Regulated FinTech Ledger (AWS)" Quick-Start Firm Engagement preset
    const fintechPresetBtn = page.getByRole('button', {
      name: /Regulated FinTech Ledger \(AWS\)/i,
    });
    await demoMoveAndClick(page, fintechPresetBtn, 1500);
    await expect(page.locator('#project-name')).toHaveValue('Regulated FinTech Ledger');

    const refineBtn = page.getByRole('button', { name: /Refine Brief \(Tier-0\)/i });
    if (await refineBtn.isVisible()) {
      await demoMoveAndClick(page, refineBtn, 1400);
    }

    await demoMoveAndClick(page, page.getByRole('button', { name: /Create and run/i }), 1200);
    await page.waitForURL(/\/projects\/[^/]+/, { timeout: 45_000 });

    // =========================================================================
    // ACT 2: Departmental Sign-Off Ledger, Boardroom & Interactive Canvas (0:22–0:52)
    // =========================================================================
    await setChapter(
      page,
      'ACT 2 OF 6 • AUTONOMOUS FIRM SIGN-OFF LEDGER',
      'Departmental Approvals Across 4 Cloud Engineering Practices',
      'Verified sign-offs from Architecture, Security & Compliance, FinOps, and Platform SRE',
      1500,
    );

    const archTabBtn = page.getByRole('button', { name: 'Architecture', exact: true });
    await expect(archTabBtn).toBeVisible({ timeout: 60_000 });
    // Wait until workflow completes so the Overview sign-off ledger and all tabs are populated
    await expect(page.getByText('completed').first()).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(900);

    // Highlight the 4-card Autonomous Firm Sign-Off Ledger on the Overview tab
    const ledgerHeading = page.getByText('Autonomous Firm Sign-Off Ledger').first();
    await expect(ledgerHeading).toBeVisible({ timeout: 30_000 });
    await ledgerHeading.scrollIntoViewIfNeeded().catch(() => undefined);
    await page.waitForTimeout(1000);

    for (const practiceName of [
      'Systems Architecture Practice',
      'Security & Compliance Practice',
      'FinOps & Cloud Economics Practice',
      'Platform & SRE Delivery Practice',
    ]) {
      const cardEl = page.getByText(practiceName, { exact: true }).first();
      if (await cardEl.isVisible().catch(() => false)) {
        const box = await cardEl.boundingBox();
        if (box) {
          await moveCursorToBox(page, box.x + box.width / 2, box.y + box.height / 2);
          await page.waitForTimeout(450);
        }
      }
    }
    await page.waitForTimeout(1200);

    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await page.waitForTimeout(500);

    await setChapter(
      page,
      'ACT 2 OF 6 • CAUSAL BOARDROOM & TOPOLOGY',
      'Virtual Boardroom Debate, Interactive Canvas & Unified State Graph',
      'Architect, Security Lead & FinOps personas enforce constraints across the live service DAG',
      1400,
    );

    await demoMoveAndClick(page, archTabBtn, 1400);

    // Scroll smoothly through Virtual Boardroom Debate
    await page.mouse.wheel(0, 320);
    await page.waitForTimeout(1200);

    // Interact with React Flow ArchitectureCanvas
    const firstCanvasNode = page.locator('.react-flow__node').first();
    if (await firstCanvasNode.isVisible().catch(() => false)) {
      await demoMoveAndClick(page, firstCanvasNode, 900);
    }

    const recalcBtn = page.getByRole('button', { name: /Recalculate & Re-Validate/i });
    if (await recalcBtn.isVisible().catch(() => false)) {
      await demoMoveAndClick(page, recalcBtn, 1600);
    }

    // Scroll to Network Latency, SLA & SPOF Analysis and Unified State Graph Lineage
    await page.mouse.wheel(0, 520);
    await page.waitForTimeout(1200);

    const impactBtn = page.getByRole('button', { name: /Run Impact Trace/i });
    if (await impactBtn.isVisible().catch(() => false)) {
      await demoMoveAndClick(page, impactBtn, 1500);
    }

    // =========================================================================
    // ACT 3: Self-Healing Terraform Loop & 5-Target Artifacts (0:45–1:10)
    // =========================================================================
    await page.mouse.wheel(0, -900);
    await page.waitForTimeout(500);
    await setChapter(
      page,
      'ACT 3 OF 6 • SELF-HEALING TERRAFORM',
      'Iterative HCL Validation & Multi-Target Artifact Synthesis',
      'Validating HCL via terraform validate -json alongside Kubernetes/ArgoCD & state-diff rollback',
      1400,
    );

    await demoMoveAndClick(page, page.getByRole('button', { name: 'Artifacts', exact: true }), 1400);

    for (const fileName of ['main.tf', 'k8s-manifests.yaml', 'rollback.tf', 'rollback.sh']) {
      const fileBtn = page.getByRole('button', { name: new RegExp(fileName, 'i') }).first();
      if (await fileBtn.isVisible().catch(() => false)) {
        await demoMoveAndClick(page, fileBtn, 1200);
      }
    }

    // =========================================================================
    // ACT 4: SKU-Grounded Monte Carlo Costing, STRIDE/PSD2 & Copilot What-If (1:10–1:35)
    // =========================================================================
    await setChapter(
      page,
      'ACT 4 OF 6 • FINOPS, STRIDE & COPILOT',
      '10,000-Iteration Monte Carlo Costing, PSD2/STRIDE & What-If Engine',
      'Simulating p50/p90/p99 traffic spikes, threat mitigations, Jira sync & perturbation deltas',
      1400,
    );

    await demoMoveAndClick(page, page.getByRole('button', { name: 'Cost', exact: true }), 1600);
    await page.mouse.wheel(0, 260);
    await page.waitForTimeout(1000);
    await page.mouse.wheel(0, -260);

    await demoMoveAndClick(page, page.getByRole('button', { name: 'Risks', exact: true }), 1300);
    await demoMoveAndClick(page, page.getByRole('button', { name: 'Compliance', exact: true }), 1300);
    await demoMoveAndClick(page, page.getByRole('button', { name: 'ADRs', exact: true }), 1200);

    const jiraBtn = page.getByRole('button', { name: /Sync Delivery Backlog to Jira/i });
    if (await jiraBtn.isVisible().catch(() => false)) {
      await demoMoveAndClick(page, jiraBtn, 1500);
    }

    // Open Metis Copilot and trigger What-If perturbation
    const askMetisBtn = page.getByRole('button', { name: /Ask Metis/i }).first();
    await demoMoveAndClick(page, askMetisBtn, 1100);

    const whatIfBtn = page.getByRole('button', {
      name: /Switch cloud provider from AWS to Azure/i,
    });
    if (await whatIfBtn.isVisible().catch(() => false)) {
      await demoMoveAndClick(page, whatIfBtn, 2200);
    }

    const closeCopilotBtn = page.getByRole('button', { name: /Close copilot/i }).last();
    if (await closeCopilotBtn.isVisible().catch(() => false)) {
      await demoMoveAndClick(page, closeCopilotBtn, 800);
    }

    // =========================================================================
    // ACT 5: Multi-Cloud Deploy Panel & Presentation Mode (1:35–1:50)
    // =========================================================================
    await setChapter(
      page,
      'ACT 5 OF 6 • UNIVERSAL LAUNCHPAD & PRESENT',
      '5-Target Cloud Dispatch & Executive Presentation Mode',
      'Deploying across AWS, Azure, GCP, Kubernetes & Local Docker with live telemetry stream',
      1400,
    );

    await demoMoveAndClick(page, page.getByRole('button', { name: 'Artifacts', exact: true }), 1100);

    const deployPanel = page.getByTestId('deploy-panel');
    await deployPanel.scrollIntoViewIfNeeded().catch(() => undefined);
    const targetSelect = deployPanel.getByTestId('deploy-target');
    if (await targetSelect.isVisible().catch(() => false)) {
      for (const target of ['aws', 'azure', 'gcp', 'kubernetes', 'local', 'simulation']) {
        await targetSelect.selectOption(target).catch(() => undefined);
        await page.waitForTimeout(260);
      }
      await demoMoveAndClick(page, deployPanel.getByTestId('deploy-button'), 1200);
      await expect(
        deployPanel.getByText('Simulation complete. No infrastructure was created.'),
      ).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(1100);
    }

    await page.goto('/', { waitUntil: 'networkidle' });
    await ensureOverlay(page);
    const presentBtn = page.getByRole('button', { name: /^Present$/i }).first();
    if (await presentBtn.isVisible().catch(() => false)) {
      await demoMoveAndClick(page, presentBtn, 2400);
      const nextStageBtn = page.getByRole('button', { name: /Next stage/i });
      if (await nextStageBtn.isVisible().catch(() => false)) {
        await demoMoveAndClick(page, nextStageBtn, 1400);
      }
      const exitPresentBtn = page.getByRole('button', { name: /Exit presentation mode/i });
      if (await exitPresentBtn.isVisible().catch(() => false)) {
        await demoMoveAndClick(page, exitPresentBtn, 900);
      }
    }

    // =========================================================================
    // ACT 6: Reverse Infrastructure Import & Global Commercial Readiness (1:50–2:05)
    // =========================================================================
    await setChapter(
      page,
      'ACT 6 OF 6 • BROWNFIELD IMPORT & COMMERCIAL SAAS',
      'Reverse HCL Ingestion, Multi-Currency Billing & Live Quotas',
      'Ingesting existing Terraform into architecture graphs with USD/EUR/INR metering & billing portal',
      1400,
    );

    await page.goto('/projects', { waitUntil: 'networkidle' });
    await ensureOverlay(page);
    await demoMoveAndClick(page, page.getByRole('button', { name: /Import HCL \/ State/i }), 900);

    const nameInput = page.getByPlaceholder(/Workspace name/i);
    const hclInput = page.getByPlaceholder(/resource "aws_vpc"/i);
    await demoType(page, nameInput, 'Production VPC Brownfield', 22);
    await demoType(
      page,
      hclInput,
      'resource "aws_vpc" "core" { cidr_block = "10.0.0.0/16" }\nresource "aws_db_instance" "ledger" { engine = "postgres" }',
      14,
    );
    await demoMoveAndClick(page, page.getByRole('button', { name: /Import & Analyze/i }), 1600);
    await page.waitForURL(/\/projects\/[^/]+/, { timeout: 30_000 });
    await page.waitForTimeout(1000);

    await page.goto('/settings/billing', { waitUntil: 'networkidle' });
    await ensureOverlay(page);
    await page.waitForTimeout(1000);

    for (const currencyCode of ['USD', 'EUR', 'INR']) {
      const currencyBtn = page.getByRole('button', { name: currencyCode, exact: true });
      if (await currencyBtn.isVisible().catch(() => false)) {
        await demoMoveAndClick(page, currencyBtn, 750);
      }
    }

    const portalBtn = page.getByRole('button', { name: /Manage Subscription & Invoices/i });
    if (await portalBtn.isVisible().catch(() => false)) {
      await demoMoveAndClick(page, portalBtn, 1800);
    }

    await setChapter(
      page,
      'METIS v1.0 • READY FOR PRODUCTION',
      'The Autonomous Full-Stack Cloud Engineering Firm',
      '201 Passing Backend Tests • 4 Practice Sign-Offs • 5 Cloud Deploy Targets • Multi-Agent Governance',
      2200,
    );

    const video = page.video();
    await context.close();
    const videoPath = await video?.path();
    expect(videoPath).toBeTruthy();
  });
});
