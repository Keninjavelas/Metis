import { API_BASE_URL } from "./client";

export function getArtifactDownloadUrl(artifactId: string): string {
  return `${API_BASE_URL}/artifacts/${artifactId}/download`;
}
