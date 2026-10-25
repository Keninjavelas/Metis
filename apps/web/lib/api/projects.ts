import { fetchClient, takeBootPrefetch } from "./client";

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
  // fetchClient leaves the Content-Type unset for FormData so the browser can
  // add the multipart boundary itself.
  return fetchClient("/projects", {
    method: "POST",
    body: formData,
  });
}

export async function getProject(id: string): Promise<Project> {
  const prefetched = takeBootPrefetch<Project>("project", id);
  if (prefetched) return prefetched;
  return fetchClient(`/projects/${id}`);
}

export async function listProjects(): Promise<Project[]> {
  return fetchClient(`/projects`);
}

export async function deleteProject(id: string): Promise<void> {
  await fetchClient(`/projects/${id}`, { method: "DELETE" });
}
