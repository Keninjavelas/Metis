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
  is_demo: boolean;
  summary: string | null;
  
  // Advanced Assessment Scores
  health_score: number | null;
  security_score: number | null;
  scalability_score: number | null;
  reliability_score: number | null;
  cost_efficiency_score: number | null;
  maintainability_score: number | null;
  
  // Cost Estimation
  estimated_monthly_cost: number | null;
  estimated_annual_cost: number | null;
  cost_breakdown: Record<string, any> | null;
  
  // Advanced Data
  threat_model: Record<string, any> | null;
  adrs: any[] | null;
  alternatives: any[] | null;

  started_at: string;
  completed_at: string | null;
  agent_outputs: AgentOutputRead[];
  artifacts: ArtifactRead[];
};

export type ProjectRead = {
  id: string;
  organization_id: string;
  name: string;
  description: string;
  source_text: string;
  source_filename: string | null;
  frameworks: string[];
  is_demo: boolean;
  demo_scenario_id: string | null;
  created_at: string;
  workflow_runs: WorkflowRunRead[];
};

export type DashboardSummary = {
  total_projects: number;
  total_runs: number;
  total_artifacts: number;
  recent_projects: ProjectRead[];
};
