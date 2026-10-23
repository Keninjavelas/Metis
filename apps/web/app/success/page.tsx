"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Loader2, XCircle, Clock } from "lucide-react";
import { getWorkflowRun } from "@/lib/api/workflows";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

export default function RunSummaryPage() {
  const [runId, setRunId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setRunId(params.get("run"));
    setReady(true);
  }, []);

  const { data: run, isLoading, isError, error } = useQuery({
    queryKey: ["run-summary", runId],
    queryFn: () => getWorkflowRun(runId!),
    enabled: !!runId,
  });

  if (!ready || (runId && isLoading)) {
    return (
      <div className="flex flex-1 items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!runId) {
    return (
      <div className="flex flex-1 items-center justify-center bg-background p-6">
        <div className="max-w-md space-y-4 text-center">
          <Clock className="mx-auto h-10 w-10 text-secondary/40" />
          <h1 className="text-xl font-semibold text-foreground">No run selected</h1>
          <p className="text-sm text-secondary">
            This page summarizes a completed pipeline run. Open a project and choose a run to see its results.
          </p>
          <Button asChild>
            <Link href="/projects">
              Browse projects <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-1 items-center justify-center bg-background p-6">
        <div className="max-w-md space-y-4 text-center">
          <XCircle className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="text-xl font-semibold text-foreground">Run not available</h1>
          <p className="text-sm text-secondary">{(error as Error)?.message || "The run could not be loaded."}</p>
          <Button asChild variant="outline">
            <Link href="/projects">Back to projects</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!run) return null;

  const completed = run.status === "completed";
  const scores = [
    { label: "Health", value: run.health_score },
    { label: "Security", value: run.security_score },
    { label: "Scalability", value: run.scalability_score },
    { label: "Reliability", value: run.reliability_score },
    { label: "Cost efficiency", value: run.cost_efficiency_score },
    { label: "Maintainability", value: run.maintainability_score },
  ].filter((score) => score.value != null);

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-3xl space-y-6 px-5 py-12 lg:px-8">
        <div className="flex items-start gap-4">
          {completed ? (
            <CheckCircle2 className="mt-0.5 h-8 w-8 shrink-0 text-green-500" />
          ) : (
            <XCircle className="mt-0.5 h-8 w-8 shrink-0 text-amber-500" />
          )}
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {completed ? "Pipeline run completed" : `Run ${run.status}`}
            </h1>
            <p className="mt-1 text-sm text-secondary">
              Version {run.version ?? "—"} · provider {run.provider_used ?? "not recorded"} ·{" "}
              {run.completed_at ? new Date(run.completed_at).toLocaleString() : "not finished"}
            </p>
          </div>
        </div>

        {scores.length > 0 && (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {scores.map((score) => (
              <div key={score.label} className="rounded-xl border border-border bg-surface p-4">
                <p className="text-xs text-secondary">{score.label}</p>
                <p
                  className={cn(
                    "mt-1 text-2xl font-semibold tabular-nums",
                    Number(score.value) >= 80
                      ? "text-green-500"
                      : Number(score.value) >= 60
                        ? "text-amber-500"
                        : "text-red-500"
                  )}
                >
                  {score.value}
                </p>
              </div>
            ))}
          </section>
        )}

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-secondary">Estimated monthly cost</p>
            <p className="mt-1 text-xl font-semibold text-foreground">
              {run.estimated_monthly_cost != null
                ? `$${Math.round(run.estimated_monthly_cost).toLocaleString()}`
                : "Not recorded"}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-secondary">Agent outputs / artifacts</p>
            <p className="mt-1 text-xl font-semibold text-foreground">
              {run.agent_outputs?.length ?? 0} / {run.artifacts?.length ?? 0}
            </p>
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href={`/projects/${run.project_id}?run=${run.id}`}>
              Open in workspace <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/projects">Back to projects</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
