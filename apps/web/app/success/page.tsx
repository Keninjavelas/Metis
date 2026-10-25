"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Reveal } from "@/components/editorial";
import { Button } from "@/components/ui";
import { getWorkflowRun } from "@/lib/api/workflows";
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
        <div className="max-w-md text-center">
          <span className="eyebrow">00 / No run</span>
          <h1 className="mt-3 font-display text-3xl text-foreground">No run selected</h1>
          <p className="mt-2 text-sm leading-relaxed text-secondary">
            This page summarizes a completed pipeline run. Open a project and choose a run to see its results.
          </p>
          <Button asChild className="mt-6">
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
        <div className="max-w-md text-center">
          <span className="eyebrow">Run / Error</span>
          <h1 className="mt-3 font-display text-3xl text-foreground">Run not available</h1>
          <p className="mt-2 text-sm text-secondary">{(error as Error)?.message || "The run could not be loaded."}</p>
          <Button asChild variant="outline" className="mt-6">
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
      <div className="mx-auto max-w-3xl space-y-10 px-5 py-12 lg:px-8 lg:py-16">
        <Reveal>
          <div className="flex items-start gap-4 border-b border-border pb-8">
            {completed ? (
              <CheckCircle2 className="mt-1 h-7 w-7 shrink-0 text-accent" />
            ) : (
              <XCircle className="mt-1 h-7 w-7 shrink-0 text-amber-500" />
            )}
            <div>
              <p className="eyebrow">Run summary</p>
              <h1 className="mt-2 font-display text-4xl leading-none tracking-tight text-foreground">
                {completed ? "Pipeline complete." : `Run ${run.status}.`}
              </h1>
              <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-secondary">
                Version {run.version ?? "—"} · provider {run.provider_used ?? "not recorded"} ·{" "}
                {run.completed_at ? new Date(run.completed_at).toLocaleString() : "not finished"}
              </p>
            </div>
          </div>
        </Reveal>

        {scores.length > 0 && (
          <section className="grid grid-cols-2 gap-px border border-border bg-border sm:grid-cols-3">
            {scores.map((score) => (
              <div key={score.label} className="bg-background p-4">
                <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-secondary">{score.label}</p>
                <p
                  className={cn(
                    "mt-1.5 font-display text-3xl leading-none tabular-nums",
                    Number(score.value) >= 80
                      ? "text-accent"
                      : Number(score.value) >= 60
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-primary"
                  )}
                >
                  {score.value}
                </p>
              </div>
            ))}
          </section>
        )}

        <section className="grid gap-px border border-border bg-border sm:grid-cols-2">
          <div className="bg-background p-5">
            <p className="eyebrow">Estimated monthly cost</p>
            <p className="mt-2 font-display text-2xl text-foreground">
              {run.estimated_monthly_cost != null
                ? `$${Math.round(run.estimated_monthly_cost).toLocaleString()}`
                : "Not recorded"}
            </p>
          </div>
          <div className="bg-background p-5">
            <p className="eyebrow">Agent outputs / artifacts</p>
            <p className="mt-2 font-display text-2xl text-foreground">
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
