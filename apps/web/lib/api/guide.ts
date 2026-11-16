import { fetchClient } from "./client";

export interface GuideEvidence {
  generated_at: string;
  provider: string;
  model?: string | null;
  workspace_view?: string | null;
  context_sources: string[];
  evidence_confidence: "high" | "medium" | "low";
  confidence_basis: string;
}

export interface GuideResponse {
  title: string;
  answer: string;
  key_points: string[];
  suggested_questions: string[];
  citations: string[];
  evidence?: GuideEvidence;
}

export interface WhatIfResponse {
  proposed_change: string;
  analysis: GuideResponse;
  affected_artifacts: string[];
  current_run_id: string;
  recommendation: string;
  cached: boolean;
}

export async function explainProjectContext(
  projectId: string,
  payload: { topic: string; prompt: string; runId?: string; workspaceView?: string },
) {
  return fetchClient(`/projects/${projectId}/guide/explain`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      topic: payload.topic,
      prompt: payload.prompt,
      run_id: payload.runId,
      workspace_view: payload.workspaceView,
    }),
  }) as Promise<GuideResponse>;
}

export async function askAboutProject(
  projectId: string,
  payload: { question: string; runId?: string; workspaceView?: string },
) {
  return fetchClient(`/projects/${projectId}/guide/ask`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      question: payload.question,
      run_id: payload.runId,
      workspace_view: payload.workspaceView,
    }),
  }) as Promise<GuideResponse>;
}

export async function runWhatIfAnalysis(
  projectId: string,
  payload: { changeDescription: string; runId: string; affectedArtifacts?: string[] },
) {
  return fetchClient(`/projects/${projectId}/guide/what-if`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      change_description: payload.changeDescription,
      run_id: payload.runId,
      affected_artifacts: payload.affectedArtifacts ?? ["architecture", "cost_modeling", "adrs"],
    }),
  }) as Promise<WhatIfResponse>;
}
