import { fetchClient, API_BASE_URL } from "./api/client";
import { DashboardSummary, ProjectRead, WorkflowRunRead } from "./types";

/** Get the current access token from localStorage. */
function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = localStorage.getItem("metis_auth");
    if (saved) {
      const parsed = JSON.parse(saved);
      return parsed.access_token ?? null;
    }
  } catch {
    // ignore
  }
  return null;
}

async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers || {});
  const token = getAccessToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return fetch(url, { ...options, headers });
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail ?? "Request failed.");
  }
  return response.json() as Promise<T>;
}

export async function fetchDashboard(): Promise<DashboardSummary> {
  const response = await authFetch(`${API_BASE_URL}/dashboard`);
  return parseResponse<DashboardSummary>(response);
}

export async function fetchProjects(): Promise<ProjectRead[]> {
  return fetchClient("/projects");
}

export async function fetchProject(projectId: string): Promise<ProjectRead> {
  return fetchClient(`/projects/${projectId}`);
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

  const response = await authFetch(`${API_BASE_URL}/projects`, {
    method: "POST",
    body: form,
  });
  return parseResponse<ProjectRead>(response);
}

export async function createWorkflowRun(projectId: string): Promise<WorkflowRunRead> {
  return fetchClient("/workflow-runs", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ project_id: projectId }),
  });
}
