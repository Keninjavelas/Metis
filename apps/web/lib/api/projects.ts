import { fetchClient } from "./client";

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
  const url = `${process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000"}/projects`;
  const response = await fetch(url, {
    method: "POST",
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
