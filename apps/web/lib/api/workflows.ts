import { fetchClient, takeBootPrefetch } from "./client";

export interface DepartmentSignOff {
  department: string;
  lead_persona: string;
  status: "APPROVED" | "CONDITIONAL";
  deliverable_summary: string;
  key_metric: string;
  signed_at: string;
}

export interface FirmSignOffLedger {
  engagement_name: string;
  cloud_provider: string;
  overall_status: "APPROVED" | "CONDITIONAL";
  departments: DepartmentSignOff[];
  generated_at: string;
}

export interface AgentOutput {
  id: string;
  agent_name: string;
  json_output: any;
  execution_time_ms?: {
    total: number;
    execution_mode?: "live" | "deterministic" | "deterministic_fallback";
    fallback_reason?: string;
    [key: string]: unknown;
  };
  token_count?: {
    input: number;
    output: number;
  };
  created_at: string;
}

export interface Artifact {
  id: string;
  artifact_type: string;
  file_name: string;
  file_path: string;
  content_type: string;
  storage_url?: string;
  created_at: string;
}

export interface WorkflowRun {
  id: string;
  project_id: string;
  version?: number;
  label?: string | null;
  status: "queued" | "running" | "completed" | "failed";
  is_demo?: boolean;
  summary?: string | null;
  
  // Advanced Assessment Scores
  health_score?: number;
  security_score?: number;
  scalability_score?: number;
  reliability_score?: number;
  cost_efficiency_score?: number;
  maintainability_score?: number;
  
  // Cost Estimation
  estimated_monthly_cost?: number;
  estimated_annual_cost?: number;
  cost_breakdown?: Record<string, any>;
  
  // Advanced Data
  threat_model?: Record<string, any>;
  adrs?: any[];
  alternatives?: any[];

  provider_used?: string;
  execution_time_ms?: {
    total: number;
    execution_mode?: "live" | "deterministic" | "deterministic_fallback";
    fallback_reasons?: Record<string, string>;
    stages?: Record<string, number>;
    firm_signoffs?: FirmSignOffLedger;
  };
  total_tokens?: {
    input: number;
    output: number;
  };
  estimated_cost_usd?: {
    total: number;
  };
  started_at: string;
  completed_at?: string;
  agent_outputs: AgentOutput[];
  artifacts: Artifact[];
}

export function normalizeProviderName(name?: string | null): string | undefined {
  const normalized = name?.trim().toLowerCase();
  if (!normalized) return undefined;
  if (normalized === "generic" || normalized === "openai-compatible") {
    return "openai-compatible";
  }
  return normalized;
}

export async function startWorkflow(projectId: string, stages?: string[]): Promise<WorkflowRun> {
  let userKey: string | undefined;
  let provider: string | undefined;

  if (typeof window !== "undefined") {
    const rawKey = localStorage.getItem("metis_api_key")?.trim();
    const rawProvider = localStorage.getItem("metis_provider");
    if (rawKey) {
      userKey = rawKey;
      provider = normalizeProviderName(rawProvider);
    } else if (rawProvider) {
      provider = normalizeProviderName(rawProvider);
    }
  }

  return fetchClient("/workflow-runs", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      project_id: projectId,
      stages: stages,
      ...(userKey ? { api_key: userKey } : {}),
      ...(provider ? { provider } : {}),
    }),
  });
}

export async function getWorkflowRun(runId: string): Promise<WorkflowRun> {
  const prefetched = takeBootPrefetch<WorkflowRun>("run", runId);
  if (prefetched) return prefetched;
  return fetchClient(`/workflow-runs/${runId}`);
}

export async function getWorkflowDiff(fromId: string, toId: string) {
  return fetchClient(`/workflow-runs/diff?from_id=${fromId}&to_id=${toId}`);
}

export async function listProjectVersions(projectId: string): Promise<WorkflowRun[]> {
  return fetchClient(`/workflow-runs/by-project/${projectId}/versions`);
}
