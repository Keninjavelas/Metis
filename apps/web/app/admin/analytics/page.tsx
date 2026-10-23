"use client";

import { useQuery } from "@tanstack/react-query";
import { TrendingUp, Users, Presentation, Settings, MessageSquare, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui";
import { fetchClient } from "@/lib/api/client";

interface DashboardMetrics {
  signups: number;
  demo_launches: number;
  workflow_runs: number;
}

interface FeedbackItem {
  id: string;
  type: string;
  description: string;
  status: string;
}

export default function AdminAnalyticsPage() {
  const metricsQuery = useQuery({
    queryKey: ["telemetry-dashboard"],
    queryFn: () => fetchClient("/telemetry/dashboard"),
  });

  const feedbackQuery = useQuery({
    queryKey: ["admin-feedback"],
    queryFn: () => fetchClient("/feedback"),
  });

  const metrics: DashboardMetrics | undefined = metricsQuery.data?.metrics;
  const feedback: FeedbackItem[] = Array.isArray(feedbackQuery.data) ? feedbackQuery.data : [];
  const loading = metricsQuery.isLoading || feedbackQuery.isLoading;

  return (
    <div className="flex-1 overflow-y-auto bg-background p-6 lg:p-10">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="space-y-2">
          <Badge tone="primary">Admin Workspace</Badge>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Launch analytics</h1>
          <p className="text-sm text-secondary">
            Telemetry recorded by the workspace. Counts reflect tracked product events.
          </p>
        </header>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-secondary">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading analytics...
          </div>
        ) : metricsQuery.isError || feedbackQuery.isError ? (
          <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-500">
            Analytics require an admin session. Sign in as an organization admin to view this page.
          </div>
        ) : (
          <>
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <MetricCard icon={Users} label="Tracked signups" value={metrics?.signups ?? 0} />
              <MetricCard icon={Presentation} label="Demo launches" value={metrics?.demo_launches ?? 0} />
              <MetricCard icon={Settings} label="Workflow runs" value={metrics?.workflow_runs ?? 0} />
            </section>

            <section className="space-y-4">
              <h2 className="border-b border-border/40 pb-3 text-lg font-semibold text-foreground">
                Recent feedback
              </h2>
              {feedback.length === 0 ? (
                <p className="text-sm text-secondary">No feedback has been submitted yet.</p>
              ) : (
                <div className="space-y-3">
                  {feedback.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start gap-3 rounded-xl border border-border/40 bg-white p-4 dark:bg-white/[0.02]"
                    >
                      <div className="rounded-lg bg-primary/10 p-2 text-primary">
                        <MessageSquare className="h-4 w-4" />
                      </div>
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                            {item.type}
                          </span>
                          <Badge tone={item.status === "new" ? "primary" : "default"} className="text-[9px]">
                            {item.status}
                          </Badge>
                        </div>
                        <p className="text-sm text-foreground/80">{item.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function MetricCard({ icon: Icon, label, value }: { icon: any; label: string; value: number }) {
  return (
    <div className="space-y-3 rounded-2xl border border-border/40 bg-white p-5 dark:bg-white/[0.02]">
      <div className="flex items-center gap-2 text-secondary/60">
        <Icon className="h-4 w-4" />
        <span className="text-[11px] font-semibold uppercase tracking-wider">{label}</span>
      </div>
      <p className="text-3xl font-bold tracking-tight text-foreground">{value}</p>
    </div>
  );
}
