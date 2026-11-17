import * as vscode from "vscode";

const API_VERSION = "v1";

interface WorkflowRun {
  id: string;
  status: string;
  project_id: string;
  health_score?: number;
  estimated_monthly_cost?: number;
}

interface Project {
  id: string;
  name: string;
  description?: string;
}

function getConfig() {
  const cfg = vscode.workspace.getConfiguration("metis");
  return {
    apiBaseUrl: (cfg.get<string>("apiBaseUrl") ?? "http://localhost:8000").replace(/\/$/, ""),
    dashboardUrl: (cfg.get<string>("dashboardUrl") ?? "http://localhost:3000").replace(/\/$/, ""),
    apiToken: cfg.get<string>("apiToken") ?? "",
    defaultProvider: cfg.get<string>("defaultProvider") ?? "aws",
    openDashboardOnComplete: cfg.get<boolean>("openDashboardOnComplete") ?? true,
  };
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const { apiBaseUrl, apiToken } = getConfig();
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(apiToken ? { Authorization: `Bearer ${apiToken}` } : {}),
    ...((options.headers as Record<string, string> | undefined) ?? {}),
  };
  const response = await fetch(`${apiBaseUrl}${path}`, { ...options, headers });
  if (!response.ok) {
    const text = await response.text().catch(() => response.statusText);
    throw new Error(`Metis API ${response.status}: ${text}`);
  }
  return response.json() as Promise<T>;
}

async function buildFromBrief(brief: string, provider: string): Promise<{ project_id: string; run_id: string }> {
  // POST /projects is multipart/form-data, not JSON.
  const form = new FormData();
  form.append("name", brief.slice(0, 80));
  form.append("description", "Created from the Metis VS Code extension.");
  form.append("requirements_text", brief);
  form.append("frameworks", "");

  const project = await apiFetch<Project>("/projects", { method: "POST", body: form });

  const run = await apiFetch<WorkflowRun>("/workflow-runs", {
    method: "POST",
    body: JSON.stringify({ project_id: project.id, provider }),
  });

  return { project_id: project.id, run_id: run.id };
}

async function pollRunStatus(runId: string, token: vscode.CancellationToken): Promise<WorkflowRun> {
  const maxAttempts = 60;
  for (let i = 0; i < maxAttempts; i++) {
    if (token.isCancellationRequested) {
      throw new Error("Cancelled");
    }
    const run = await apiFetch<WorkflowRun>(`/workflow-runs/${runId}`);
    if (run.status === "completed" || run.status === "failed") {
      return run;
    }
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  throw new Error("Workflow timed out after 5 minutes");
}

export function activate(context: vscode.ExtensionContext) {
  // ── Command: Build from Brief ───────────────────────────────────────────────
  const buildCmd = vscode.commands.registerCommand("metis.buildFromBrief", async () => {
    const editor = vscode.window.activeTextEditor;
    let brief: string | undefined;

    if (editor) {
      const selection = editor.selection;
      brief = editor.document.getText(selection.isEmpty ? undefined : selection).trim();
    }

    if (!brief) {
      brief = await vscode.window.showInputBox({
        prompt: "Describe the architecture you want to build",
        placeHolder: "e.g. High-availability e-commerce platform on AWS with PostgreSQL and Redis",
        ignoreFocusOut: true,
      });
    }

    if (!brief) {
      return;
    }

    const { defaultProvider, openDashboardOnComplete, dashboardUrl } = getConfig();

    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: "Metis",
        cancellable: true,
      },
      async (progress, token) => {
        progress.report({ message: "Creating project…" });
        let runResult: { project_id: string; run_id: string };
        try {
          runResult = await buildFromBrief(brief!, defaultProvider);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`Metis: Failed to start workflow — ${msg}`);
          return;
        }

        progress.report({ message: "Running boardroom debate…", increment: 10 });

        let finalRun: WorkflowRun;
        try {
          finalRun = await pollRunStatus(runResult.run_id, token);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`Metis: Workflow error — ${msg}`);
          return;
        }

        if (finalRun.status === "failed") {
          vscode.window.showErrorMessage("Metis: Workflow run failed. Check the Metis dashboard for details.");
          return;
        }

        progress.report({ message: "Complete!", increment: 100 });

        const projectUrl = `${dashboardUrl}/projects/${runResult.project_id}`;
        const score = finalRun.health_score != null ? ` — Health Score: ${finalRun.health_score}/100` : "";
        const cost = finalRun.estimated_monthly_cost != null
          ? ` | Est. cost: $${finalRun.estimated_monthly_cost.toFixed(2)}/mo`
          : "";

        const action = await vscode.window.showInformationMessage(
          `Metis workflow complete${score}${cost}`,
          "Open Dashboard",
          "Dismiss"
        );

        if (action === "Open Dashboard" || (action === undefined && openDashboardOnComplete)) {
          vscode.env.openExternal(vscode.Uri.parse(projectUrl));
        }
      }
    );
  });

  // ── Command: Open Project in Dashboard ─────────────────────────────────────
  const openCmd = vscode.commands.registerCommand("metis.openProject", async () => {
    const { dashboardUrl } = getConfig();
    vscode.env.openExternal(vscode.Uri.parse(dashboardUrl));
  });

  // ── Command: Show Cost Estimate ─────────────────────────────────────────────
  const costCmd = vscode.commands.registerCommand("metis.showCostEstimate", async () => {
    const runId = await vscode.window.showInputBox({
      prompt: "Enter Workflow Run ID to fetch cost estimate",
      placeHolder: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
    });
    if (!runId) {
      return;
    }
    try {
      const run = await apiFetch<WorkflowRun>(`/workflow-runs/${runId}`);
      const cost = run.estimated_monthly_cost != null
        ? `$${run.estimated_monthly_cost.toFixed(2)} / month`
        : "Not available";
      vscode.window.showInformationMessage(`Metis Cost Estimate for run ${runId}: ${cost}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      vscode.window.showErrorMessage(`Metis: ${msg}`);
    }
  });

  // ── Command: Import Infrastructure ──────────────────────────────────────────
  const importCmd = vscode.commands.registerCommand("metis.importInfra", async () => {
    const editor = vscode.window.activeTextEditor;
    const rawContent = editor?.document.getText().trim();
    if (!rawContent) {
      vscode.window.showWarningMessage("Metis: Open a main.tf, terraform.tfstate, or docker-compose.yml file first.");
      return;
    }
    const name = await vscode.window.showInputBox({
      prompt: "Project name for imported infrastructure",
      value: "Imported Infrastructure",
    });
    if (!name) return;
    try {
      const created = await apiFetch<Project>("/projects/import-infra", {
        method: "POST",
        body: JSON.stringify({ name, raw_content: rawContent }),
      });
      const { dashboardUrl } = getConfig();
      vscode.window.showInformationMessage(`Metis: Imported '${created.name}' successfully.`);
      vscode.env.openExternal(vscode.Uri.parse(`${dashboardUrl}/projects/${created.id}`));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      vscode.window.showErrorMessage(`Metis: Import failed — ${msg}`);
    }
  });

  context.subscriptions.push(buildCmd, openCmd, costCmd, importCmd);
}

export function deactivate() {
  // nothing to clean up
}
