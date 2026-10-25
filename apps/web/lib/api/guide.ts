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
  evidence: GuideEvidence;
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
