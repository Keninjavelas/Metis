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
  Sparkles,
  ExternalLink,
} from "lucide-react";
import {
  getGuardianSettings,
  updateGuardianSettings,
  testSlackWebhook,
  triggerGuardianRunNow,
} from "@/lib/api/guardian";
import { Button, Input, Badge } from "@/components/ui";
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
      <div className="flex-1 overflow-y-auto px-6 sm:px-12 py-10">
        <div className="max-w-4xl mx-auto space-y-8">
          
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/40 pb-6">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Guardian Configuration</h1>
                <Badge
                  tone={settings?.frequency === "manual" ? "default" : settings ? "olive" : "default"}
                  className="normal-case inline-flex items-center gap-1"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {settings ? `${settings.frequency.toUpperCase()} SCHEDULE` : "NOT CONFIGURED"}
                </Badge>
              </div>
              <p className="text-secondary text-sm mt-1">
                Configure continuous drift detection, automated Terraform remediation workflows, and Slack alerts.
              </p>
            </div>

            <Button
              onClick={() => runNowMutation.mutate()}
              disabled={runNowMutation.isPending || settings?.is_scanning}
              className="inline-flex items-center gap-2 self-start sm:self-auto bg-green-600 hover:bg-green-700 text-white shadow-sm"
            >
              {runNowMutation.isPending || settings?.is_scanning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              Run Now
            </Button>
          </div>

          {isError && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-500">
              Guardian settings could not be loaded for this organization.
            </div>
          )}

          {/* Current Guardian Status Banner */}
          <div className="rounded-xl border border-border/60 bg-card p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-500/10 text-green-600">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">Guardian Status</h3>
                  <p className="text-xs text-secondary mt-0.5">
                    {settings?.last_run_at
                      ? `Last run: ${new Date(settings.last_run_at).toLocaleString()}`
                      : "This organization has not run a drift scan yet."}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    "inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border",
                    statusFailed
                      ? "bg-red-500/10 text-red-600 border-red-500/20"
                      : hasRecordedRun
                        ? "bg-green-500/10 text-green-600 border-green-500/20"
                        : "bg-secondary/10 text-secondary border-border"
                  )}
                >
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      statusFailed ? "bg-red-500" : hasRecordedRun ? "bg-green-500" : "bg-secondary/40"
                    )}
                  />
                  {lastStatus || "No scan recorded"}
                </span>
              </div>
            </div>

            {runStatus && (
              <div
                className={`mt-4 p-3 rounded-lg text-xs flex items-center gap-2 ${
                  runStatus.type === "success"
                    ? "bg-green-500/10 text-green-600 border border-green-500/20"
                    : "bg-red-500/10 text-red-600 border border-red-500/20"
                }`}
              >
                {runStatus.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                {runStatus.message}
              </div>
            )}
          </div>

          {/* Form Controls */}
          {isLoading ? (
            <div className="p-12 text-center text-secondary space-y-3">
              <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
              <p className="text-sm">Loading Guardian configuration...</p>
            </div>
          ) : (
            <div className="space-y-6">
              
              {/* Card 1: Schedule & Frequency */}
              <div className="rounded-xl border border-border/60 bg-card p-6 shadow-sm space-y-5">
                <div className="flex items-center gap-3 border-b border-border/40 pb-4">
                  <Clock className="h-5 w-5 text-primary" />
                  <div>
                    <h3 className="font-semibold text-foreground">Drift Detection Schedule</h3>
                    <p className="text-xs text-secondary">Set how often Guardian inspects cloud infrastructure against design baselines.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Frequency</label>
                    <select
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="daily">Daily - Recommended for active production</option>
                      <option value="weekly">Weekly - Recommended for staging environments</option>
                      <option value="monthly">Monthly - Low frequency monitoring</option>
                      <option value="manual">Manual Only - Trigger via API or UI button</option>
                    </select>
                  </div>

                  {(frequency === "daily" || frequency === "weekly") && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Scheduled Time (UTC)</label>
                      <input
                        type="time"
                        value={runTime}
                        onChange={(e) => setRunTime(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Card 2: Approval Workflow */}
              <div className="rounded-xl border border-border/60 bg-card p-6 shadow-sm space-y-5">
                <div className="flex items-center gap-3 border-b border-border/40 pb-4">
                  <Sliders className="h-5 w-5 text-primary" />
                  <div>
                    <h3 className="font-semibold text-foreground">Pull Request & Approval Workflow</h3>
                    <p className="text-xs text-secondary">Control whether automated PRs are generated or require human review.</p>
                  </div>
                </div>

                <div className="flex items-center justify-between p-4 rounded-xl border border-border/60 bg-secondary/5">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-foreground">Require Manual Approval Before PR Creation</p>
                    <p className="text-xs text-secondary">
                      When enabled, Guardian notifies engineers to approve diffs before creating GitHub/GitLab Pull Requests.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setRequireApproval(!requireApproval)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      requireApproval ? "bg-primary" : "bg-secondary/30"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        requireApproval ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Card 3: Slack Notification Preferences */}
              <div className="rounded-xl border border-border/60 bg-card p-6 shadow-sm space-y-5">
                <div className="flex items-center gap-3 border-b border-border/40 pb-4">
                  <Bell className="h-5 w-5 text-primary" />
                  <div>
                    <h3 className="font-semibold text-foreground">Slack Notifications</h3>
                    <p className="text-xs text-secondary">Receive real-time alerts when infrastructure drift is detected.</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-xs font-semibold text-foreground">Slack Incoming Webhook URL</label>
                  <div className="flex items-center gap-3">
                    <Input
                      type="url"
                      placeholder="https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXXXXXX"
                      value={slackWebhookUrl}
                      onChange={(e) => setSlackWebhookUrl(e.target.value)}
                      className="font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => testSlackMutation.mutate(slackWebhookUrl)}
                      disabled={testSlackMutation.isPending || !slackWebhookUrl}
                      className="shrink-0 inline-flex items-center gap-1.5"
                    >
                      {testSlackMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      Test
                    </Button>
                  </div>

                  {slackTestStatus && (
                    <div
                      className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
                        slackTestStatus.type === "success"
                          ? "bg-green-500/10 text-green-600 border border-green-500/20"
                          : "bg-red-500/10 text-red-600 border border-red-500/20"
                      }`}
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
              </div>

              {/* Save Bar */}
              <div className="flex items-center justify-between pt-4 border-t border-border/40">
                {saveMutation.isSuccess && (
                  <p className="text-xs text-green-600 font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    Settings saved successfully!
                  </p>
                )}
                {saveMutation.isError && (
                  <p className="text-xs text-red-600 font-semibold flex items-center gap-1.5">
                    <AlertCircle className="h-4 w-4" />
                    {(saveMutation.error as Error)?.message || "Could not save Guardian settings."}
                  </p>
                )}
                {!saveMutation.isSuccess && !saveMutation.isError && <div />}

                <Button
                  onClick={handleSave}
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center gap-2"
                >
                  {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save Changes
                </Button>
              </div>

            </div>
          )}
        </div>
      </div>
    </div>
  );
}
