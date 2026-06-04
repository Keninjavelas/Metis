import { DashboardSummary, ProjectRead, WorkflowRunRead } from "./types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

async function parseResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail ?? "Request failed.");
  }
  return response.json() as Promise<T>;
}

export async function fetchDashboard(): Promise<DashboardSummary> {
  const response = await fetch(`${API_BASE_URL}/dashboard`, { cache: "no-store" });
  return parseResponse<DashboardSummary>(response);
}

export async function fetchProjects(): Promise<ProjectRead[]> {
  const response = await fetch(`${API_BASE_URL}/projects`, { cache: "no-store" });
  return parseResponse<ProjectRead[]>(response);
}

export async function fetchProject(projectId: string): Promise<ProjectRead> {
  const response = await fetch(`${API_BASE_URL}/projects/${projectId}`, { cache: "no-store" });
  return parseResponse<ProjectRead>(response);
}

export async function createProject({
  name,
  description,
  requirementsText,
  frameworks,
  file,
}: {
  name: string;
  description: string;
  requirementsText: string;
  frameworks: string;
  file: File | null;
}): Promise<ProjectRead> {
  const form = new FormData();
  form.append("name", name);
  form.append("description", description);
  form.append("requirements_text", requirementsText);
  form.append("frameworks", frameworks);
  if (file) {
    form.append("file", file);
  }

  const response = await fetch(`${API_BASE_URL}/projects`, {
    method: "POST",
    body: form,
  });
  return parseResponse<ProjectRead>(response);
}

export async function createWorkflowRun(projectId: string): Promise<WorkflowRunRead> {
  const response = await fetch(`${API_BASE_URL}/workflow-runs`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ project_id: projectId }),
  });
  return parseResponse<WorkflowRunRead>(response);
}
