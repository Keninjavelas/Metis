import { fetchClient, API_BASE_URL } from "./client";

export interface Project {
  id: string;
  organization_id: string;
  name: string;
  description: string;
  source_text: string;
  source_filename?: string;
  frameworks: string[];
  is_demo: boolean;
  demo_scenario_id: string | null;
  created_at: string;
  workflow_runs?: any[];
}

export async function createProject(formData: FormData): Promise<Project> {
  // Using native fetch instead of fetchClient to let browser set boundary for multipart/form-data
  const url = `${API_BASE_URL}/projects`;

  // Attach JWT Bearer token
  const headers: Record<string, string> = {};
  try {
    const saved = localStorage.getItem("metis_auth");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.access_token) {
        headers["Authorization"] = `Bearer ${parsed.access_token}`;
      }
    }
  } catch {
    // ignore
  }

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Failed to create project: ${response.status}`);
  }

  return response.json();
}

export async function getProject(id: string): Promise<Project> {
  return fetchClient(`/projects/${id}`);
}

export async function listProjects(): Promise<Project[]> {
  return fetchClient(`/projects`);
}

export async function deleteProject(id: string): Promise<void> {
  const url = `${API_BASE_URL}/projects/${id}`;
  const headers: Record<string, string> = {};
  try {
    const saved = localStorage.getItem("metis_auth");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.access_token) {
        headers["Authorization"] = `Bearer ${parsed.access_token}`;
      }
    }
  } catch {
    // ignore
  }
  const response = await fetch(url, { method: "DELETE", headers });
  if (!response.ok) {
    throw new Error(`Failed to delete project: ${response.status}`);
  }
}
