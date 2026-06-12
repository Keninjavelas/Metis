import { fetchClient } from "./client";

export interface GuideResponse {
  title: string;
  answer: string;
  key_points: string[];
  suggested_questions: string[];
  citations: string[];
}

export async function explainProjectContext(projectId: string, payload: { topic: string; prompt: string; runId?: string }) {
  return fetchClient(`/projects/${projectId}/guide/explain`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      topic: payload.topic,
      prompt: payload.prompt,
      run_id: payload.runId,
    }),
  }) as Promise<GuideResponse>;
}

export async function askAboutProject(projectId: string, payload: { question: string; runId?: string }) {
  return fetchClient(`/projects/${projectId}/guide/ask`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      question: payload.question,
      run_id: payload.runId,
    }),
  }) as Promise<GuideResponse>;
}
