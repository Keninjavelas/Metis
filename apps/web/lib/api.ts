import { fetchClient } from "./api/client";
import { DashboardSummary, ProjectRead, WorkflowRunRead } from "./types";

export async function fetchDashboard(): Promise<DashboardSummary> {
  return fetchClient("/dashboard");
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

  return fetchClient("/projects", {
    method: "POST",
    body: form,
  });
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
