import { fetchClient } from "./client";

export interface Provider {
  id: string;
  provider_type: string;
  provider_name: string;
  endpoint_url: string | null;
  model_name: string | null;
  is_configured: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProviderCreate {
  provider_type: string;
  provider_name: string;
  endpoint_url?: string;
  model_name?: string;
  api_key?: string;
}

export async function getProviders(): Promise<Provider[]> {
  return fetchClient("/providers");
}

export async function saveProvider(data: ProviderCreate): Promise<Provider> {
  return fetchClient("/providers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export async function deleteProvider(id: string): Promise<void> {
  await fetchClient(`/providers/${id}`, { method: "DELETE" });
}

export async function testProvider(): Promise<{status: string, provider_name: string, detail?: string}> {
  return fetchClient("/providers/test", { method: "POST" });
}
