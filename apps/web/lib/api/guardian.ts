import { fetchClient } from "./client";

export interface GuardianSettings {
  frequency: "daily" | "weekly" | "monthly" | "manual";
  run_time: string;
  require_approval: boolean;
  slack_webhook_url: string;
  last_run_at: string;
  last_status: string;
  is_scanning: boolean;
}

export async function getGuardianSettings(): Promise<GuardianSettings> {
  return fetchClient("/guardian/settings");
}

export async function updateGuardianSettings(payload: Partial<GuardianSettings>): Promise<{ message: string; settings: GuardianSettings }> {
  return fetchClient("/guardian/settings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function testSlackWebhook(slack_webhook_url: string): Promise<{ message: string }> {
  return fetchClient("/guardian/test-slack", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slack_webhook_url }),
  });
}

export async function triggerGuardianRunNow(): Promise<{ message: string; last_run_at: string; status: string }> {
  return fetchClient("/guardian/run-now", {
    method: "POST",
  });
}
