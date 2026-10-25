"use client";

import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck,
  Clock,
  Send,
  Play,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  Bell,
  Sliders,
} from "lucide-react";
import {
  getGuardianSettings,
  updateGuardianSettings,
  testSlackWebhook,
  triggerGuardianRunNow,
} from "@/lib/api/guardian";
import { PageHeader } from "@/components/editorial";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

export default function GuardianSettingsPage() {
  const queryClient = useQueryClient();

  const { data: settings, isLoading, isError } = useQuery({
    queryKey: ["guardian-settings"],
    queryFn: getGuardianSettings,
  });

  const [frequency, setFrequency] = useState<string>("daily");
  const [runTime, setRunTime] = useState<string>("02:00");
  const [requireApproval, setRequireApproval] = useState<boolean>(true);
  const [slackWebhookUrl, setSlackWebhookUrl] = useState<string>("");

  const [slackTestStatus, setSlackTestStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [runStatus, setRunStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    if (settings) {
      setFrequency(settings.frequency || "daily");
      setRunTime(settings.run_time || "02:00");
      setRequireApproval(settings.require_approval ?? true);
      setSlackWebhookUrl(settings.slack_webhook_url || "");
    }
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: updateGuardianSettings,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["guardian-settings"] });
    },
  });

  const testSlackMutation = useMutation({
    mutationFn: (url: string) => testSlackWebhook(url),
    onSuccess: (res) => {
      setSlackTestStatus({ type: "success", message: res.message });
      setTimeout(() => setSlackTestStatus(null), 4000);
    },
    onError: (err: Error) => {
      setSlackTestStatus({ type: "error", message: err.message });
    },
  });

  const runNowMutation = useMutation({
    mutationFn: triggerGuardianRunNow,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["guardian-settings"] });
      setRunStatus({ type: "success", message: `${res.message} Status: ${res.status}` });
      setTimeout(() => setRunStatus(null), 5000);
    },
    onError: (err: Error) => {
      setRunStatus({ type: "error", message: err.message });
    },
  });

  const handleSave = () => {
    saveMutation.mutate({
      frequency: frequency as any,
      run_time: runTime,
      require_approval: requireApproval,
      slack_webhook_url: slackWebhookUrl,
    });
  };

  const lastStatus = settings?.last_status;
  const statusFailed = Boolean(lastStatus && /fail|error/i.test(lastStatus));
  const hasRecordedRun = Boolean(settings?.last_run_at && lastStatus);

  return (
    <div className="flex flex-1 overflow-hidden bg-background">
      <div className="flex-1 overflow-y-auto px-5 py-10 lg:px-8 lg:py-14">
        <div className="mx-auto max-w-4xl space-y-10">
          <PageHeader
            index="01"
            kicker="Guardian"
            title={
              <>
                Drift, <em className="text-primary">kept in check.</em>
              </>
            }
            description="Configure continuous drift detection, automated Terraform remediation workflows, and Slack alerts."
            meta={settings ? `${settings.frequency.toUpperCase()} SCHEDULE` : "NOT CONFIGURED"}
            actions={
              <Button
                onClick={() => runNowMutation.mutate()}
                disabled={runNowMutation.isPending || settings?.is_scanning}
                className="gap-2"
              >
                {runNowMutation.isPending || settings?.is_scanning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Run now
              </Button>
            }
          />

          {isError && (
            <div className="rounded-2xl border border-primary/20 bg-primary/[0.05] p-4 text-sm text-primary">
              Guardian settings could not be loaded for this organization.
            </div>
          )}

          <section className="rounded-2xl border border-border bg-surface p-6 shadow-card">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent/10 text-accent">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <span className="eyebrow">Guardian status</span>
                  <p className="mt-1 text-sm text-secondary">
                    {settings?.last_run_at
                      ? `Last run: ${new Date(settings.last_run_at).toLocaleString()}`
                      : "This organization has not run a drift scan yet."}
                  </p>
                </div>
              </div>

              <span
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.12em]",
                  statusFailed
                    ? "border-primary/25 bg-primary/[0.06] text-primary"
                    : hasRecordedRun
                      ? "border-accent/25 bg-accent/[0.08] text-accent"
                      : "border-border bg-background text-secondary"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    statusFailed ? "bg-primary" : hasRecordedRun ? "bg-accent" : "bg-secondary/40"
                  )}
                />
                {lastStatus || "No scan recorded"}
              </span>
            </div>

            {runStatus && (
              <div
                className={cn(
                  "mt-4 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs",
                  runStatus.type === "success"
                    ? "border-accent/25 bg-accent/[0.06] text-accent"
                    : "border-primary/25 bg-primary/[0.06] text-primary"
                )}
              >
                {runStatus.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                {runStatus.message}
              </div>
            )}
          </section>

          {isLoading ? (
            <div className="space-y-3 p-12 text-center text-secondary">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
              <p className="text-sm">Loading Guardian configuration…</p>
            </div>
          ) : (
            <div className="space-y-6">
              <section className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-card">
                <div className="flex items-center gap-3 border-b border-border pb-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                    <Clock className="h-4 w-4 text-primary" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl text-foreground">Drift detection schedule</h2>
                    <p className="mt-0.5 text-xs text-secondary">Set how often Guardian inspects cloud infrastructure against design baselines.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  <div className="space-y-2">
                    <label className="field-label" htmlFor="guardian-frequency">Frequency</label>
                    <select
                      id="guardian-frequency"
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value)}
                      className="input-base"
                    >
                      <option value="daily">Daily — recommended for active production</option>
                      <option value="weekly">Weekly — recommended for staging environments</option>
                      <option value="monthly">Monthly — low frequency monitoring</option>
                      <option value="manual">Manual only — trigger via API or UI button</option>
                    </select>
                  </div>

                  {(frequency === "daily" || frequency === "weekly") && (
                    <div className="space-y-2">
                      <label className="field-label" htmlFor="guardian-runtime">Scheduled time (UTC)</label>
                      <input
                        id="guardian-runtime"
                        type="time"
                        value={runTime}
                        onChange={(e) => setRunTime(e.target.value)}
                        className="input-base"
                      />
                    </div>
                  )}
                </div>
              </section>

              <section className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-card">
                <div className="flex items-center gap-3 border-b border-border pb-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                    <Sliders className="h-4 w-4 text-primary" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl text-foreground">Pull request & approval workflow</h2>
                    <p className="mt-0.5 text-xs text-secondary">Control whether automated PRs are generated or require human review.</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-6 rounded-xl border border-border bg-background/60 p-4">
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-foreground">Require manual approval before PR creation</p>
                    <p className="text-xs leading-relaxed text-secondary">
                      When enabled, Guardian notifies engineers to approve diffs before creating GitHub/GitLab pull requests.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={requireApproval}
                    aria-label="Require manual approval before pull request creation"
                    onClick={() => setRequireApproval(!requireApproval)}
                    className={cn(
                      "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border p-0.5 transition-colors duration-200",
                      requireApproval ? "border-primary bg-primary" : "border-border bg-secondary/20"
                    )}
                  >
                    <span
                      className={cn(
                        "pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition duration-200 ease-in-out",
                        requireApproval ? "translate-x-5" : "translate-x-0"
                      )}
                    />
                  </button>
                </div>
              </section>

              <section className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-card">
                <div className="flex items-center gap-3 border-b border-border pb-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                    <Bell className="h-4 w-4 text-primary" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl text-foreground">Slack notifications</h2>
                    <p className="mt-0.5 text-xs text-secondary">Receive real-time alerts when infrastructure drift is detected.</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="field-label" htmlFor="guardian-slack">Slack incoming webhook URL</label>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <input
                      id="guardian-slack"
                      type="url"
                      placeholder="https://hooks.slack.com/services/T00000000/B00000000/…"
                      value={slackWebhookUrl}
                      onChange={(e) => setSlackWebhookUrl(e.target.value)}
                      className="input-base flex-1 font-mono"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => testSlackMutation.mutate(slackWebhookUrl)}
                      disabled={testSlackMutation.isPending || !slackWebhookUrl}
                      className="shrink-0 gap-1.5"
                    >
                      {testSlackMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      Test
                    </Button>
                  </div>

                  {slackTestStatus && (
                    <div
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs",
                        slackTestStatus.type === "success"
                          ? "border-accent/25 bg-accent/[0.06] text-accent"
                          : "border-primary/25 bg-primary/[0.06] text-primary"
                      )}
                    >
                      {slackTestStatus.type === "success" ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 shrink-0" />
                      )}
                      {slackTestStatus.message}
                    </div>
                  )}
                </div>
              </section>

              <div className="flex items-center justify-between border-t border-border pt-5">
                {saveMutation.isSuccess && (
                  <p className="flex items-center gap-1.5 text-xs text-accent">
                    <CheckCircle2 className="h-4 w-4" />
                    Settings saved.
                  </p>
                )}
                {saveMutation.isError && (
                  <p className="flex items-center gap-1.5 text-xs text-primary">
                    <AlertCircle className="h-4 w-4" />
                    {(saveMutation.error as Error)?.message || "Could not save Guardian settings."}
                  </p>
                )}
                {!saveMutation.isSuccess && !saveMutation.isError && <div />}

                <Button
                  onClick={handleSave}
                  disabled={saveMutation.isPending}
                  className="gap-2"
                >
                  {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save changes
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
