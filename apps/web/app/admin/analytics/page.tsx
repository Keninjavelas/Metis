"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2, MessageSquare, Presentation, Settings, Users } from "lucide-react";
import { PageHeader, SectionHeading } from "@/components/editorial";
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
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="12"
          kicker="Admin / Analytics"
          title="Launch telemetry."
          description="Counts recorded by the workspace. Every figure reflects a tracked product event, not an estimate."
          meta="Admin only"
        />

        {loading ? (
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-5 py-4 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary shadow-card">
            <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading analytics
          </div>
        ) : metricsQuery.isError || feedbackQuery.isError ? (
          <div className="rounded-2xl border border-primary/25 bg-primary/[0.05] p-5 text-sm text-primary">
            Analytics require an admin session. Sign in as an organization admin to view this page.
          </div>
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-3">
              <MetricCard icon={Users} label="Tracked signups" value={metrics?.signups ?? 0} index="01" />
              <MetricCard icon={Presentation} label="Demo launches" value={metrics?.demo_launches ?? 0} index="02" />
              <MetricCard icon={Settings} label="Workflow runs" value={metrics?.workflow_runs ?? 0} index="03" />
            </section>

            <section className="space-y-5">
              <SectionHeading
                index="01"
                title="Recent feedback"
                meta={`${feedback.length} entr${feedback.length === 1 ? "y" : "ies"}`}
              />
              {feedback.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-surface/40 px-6 py-12 text-center">
                  <p className="font-display text-2xl text-foreground">The ledger is empty.</p>
                  <p className="mt-1 text-sm text-secondary">No feedback has been submitted yet.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {feedback.map((item, index) => (
                    <article key={item.id} className="flex items-start gap-4 rounded-2xl border border-border bg-surface p-5 shadow-card">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <MessageSquare className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">
                            {item.type}
                          </span>
                          <span className={item.status === "new" ? "tag tag-accent" : "tag"}>
                            {item.status}
                          </span>
                          <span className="ml-auto text-[11px] font-medium tabular-nums text-secondary/50">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-foreground">{item.description}</p>
                      </div>
                    </article>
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

function MetricCard({
  icon: Icon,
  label,
  value,
  index,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  index: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-secondary">{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/[0.07]">
          <Icon className="h-4 w-4 text-primary/70" />
        </span>
      </div>
      <p className="stat-value mt-5 text-5xl text-foreground">{value}</p>
      <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary/50">{index} / Recorded</p>
    </div>
  );
}
