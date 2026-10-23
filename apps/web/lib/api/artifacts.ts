import { API_BASE_URL } from "./client";

function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = localStorage.getItem("metis_auth");
    if (saved) {
      return JSON.parse(saved).access_token ?? null;
    }
  } catch {
    // ignore malformed storage
  }
  return null;
}

export function getArtifactDownloadUrl(artifactId: string): string {
  return `${API_BASE_URL}/artifacts/${artifactId}/download`;
}

export async function fetchArtifactBlob(artifactId: string): Promise<Blob> {
  const token = getAccessToken();
  const response = await fetch(getArtifactDownloadUrl(artifactId), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new Error(`Artifact fetch failed (${response.status}).`);
  }
  return response.blob();
}

export async function fetchArtifactBlobUrl(artifactId: string): Promise<string> {
  return URL.createObjectURL(await fetchArtifactBlob(artifactId));
}

export async function downloadArtifact(artifactId: string, fileName: string): Promise<void> {
  const url = await fetchArtifactBlobUrl(artifactId);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function openArtifact(artifactId: string): Promise<void> {
  // Open synchronously so the popup is not blocked while the blob loads.
  const target = window.open("", "_blank");
  try {
    const url = await fetchArtifactBlobUrl(artifactId);
    if (target) {
      target.location.href = url;
    } else {
      window.location.href = url;
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    target?.close();
    throw error;
  }
}
