import { fetchClient } from "./client";

export async function listReviews(status?: string, projectId?: string) {
  const params = new URLSearchParams();
  if (status) params.append("status_filter", status);
  if (projectId) params.append("project_id", projectId);
  
  const query = params.toString();
  return fetchClient(`/api/v1/reviews${query ? `?${query}` : ""}`);
}

export async function getReview(id: string) {
  return fetchClient(`/api/v1/reviews/${id}`);
}

export async function createReview(projectId: string, workflowRunId: string) {
  return fetchClient(`/api/v1/reviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ project_id: projectId, workflow_run_id: workflowRunId }),
  });
}

export async function submitReview(id: string, reviewerId?: string) {
  return fetchClient(`/api/v1/reviews/${id}/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reviewer_id: reviewerId }),
  });
}

export async function assignReviewer(id: string, reviewerId: string) {
  return fetchClient(`/api/v1/reviews/${id}/assign`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reviewer_id: reviewerId }),
  });
}

export async function decideReview(id: string, decision: "approve" | "reject" | "request_changes" | "comment", body: string) {
  return fetchClient(`/api/v1/reviews/${id}/decide`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision, body }),
  });
}

export async function resubmitReview(id: string) {
  return fetchClient(`/api/v1/reviews/${id}/resubmit`, { method: "POST" });
}

export async function addComment(id: string, body: string, decision?: string) {
  return fetchClient(`/api/v1/reviews/${id}/comments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ body, decision }),
  });
}
