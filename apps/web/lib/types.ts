export type AgentOutputRead = {
  id: string;
  agent_name: string;
  json_output: Record<string, unknown>;
  created_at: string;
};

export type ArtifactRead = {
  id: string;
  artifact_type: string;
  file_name: string;
  file_path: string;
  content_type: string;
  storage_url: string | null;
  created_at: string;
  download_url: string | null;
};

export type WorkflowRunRead = {
  id: string;
  project_id: string;
  status: string;
  summary: string | null;
  started_at: string;
  completed_at: string | null;
  agent_outputs: AgentOutputRead[];
  artifacts: ArtifactRead[];
};

export type ProjectRead = {
  id: string;
  name: string;
  description: string;
  source_text: string;
  source_filename: string | null;
  frameworks: string[];
  created_at: string;
  workflow_runs: WorkflowRunRead[];
};

export type DashboardSummary = {
  total_projects: number;
  total_runs: number;
  total_artifacts: number;
  recent_projects: ProjectRead[];
};
