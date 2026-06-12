import { fetchClient } from "./client";
import type { GuideResponse } from "./guide";

export interface DemoScenario {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  requirements_text: string;
  tags: string[];
  show_first: boolean;
}

export async function getDemoScenarios(): Promise<DemoScenario[]> {
  return fetchClient("/demo/scenarios");
}

export async function createDemoProject(scenarioId: string): Promise<any> {
  return fetchClient(`/demo/scenarios/${scenarioId}/projects`, { method: "POST" });
}

export async function askAboutDemoScenario(scenarioId: string, question: string): Promise<GuideResponse> {
  return fetchClient(`/demo/scenarios/${scenarioId}/guide/ask`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ question }),
  });
}
