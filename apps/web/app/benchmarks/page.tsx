"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  CheckCircle,
  Loader2,
  RefreshCcw,
  ShieldAlert,
  Target,
} from "lucide-react";
import { PageHeader, SectionHeading } from "@/components/editorial";
import { fetchClient } from "@/lib/api/client";
import { getDemoScenarios } from "@/lib/api/demo";
import { cn } from "@/lib/utils";

interface BenchmarkRun {
  id: string;
  scenario_id: string;
  provider: string;
  scores: Record<string, number>;
  total_score: number;
  reasoning: Record<string, string>;
  regression_detected: boolean;
  workflow_run_id: string | null;
  created_at: string;
}

function scoreTone(score: number) {
  if (score >= 0.8) return "text-accent";
  if (score >= 0.6) return "text-amber-500";
  return "text-primary";
}

export default function BenchmarksPage() {
  const queryClient = useQueryClient();
  const [selectedRun, setSelectedRun] = useState<BenchmarkRun | null>(null);
  const [runMessage, setRunMessage] = useState<string | null>(null);

  const runsQuery = useQuery<BenchmarkRun[]>({
    queryKey: ["benchmarks"],
    queryFn: () => fetchClient("/benchmarks"),
  });

  const scenariosQuery = useQuery({
    queryKey: ["benchmark-scenarios"],
    queryFn: getDemoScenarios,
  });

  const runMutation = useMutation({
    mutationFn: (scenarioId: string) =>
      fetchClient("/benchmarks/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario_id: scenarioId }),
      }),
    onSuccess: () => {
      setRunMessage("Benchmark completed and recorded.");
      queryClient.invalidateQueries({ queryKey: ["benchmarks"] });
    },
    onError: (error: Error) => setRunMessage(error.message || "Benchmark run failed."),
  });

  const runs = useMemo(() => runsQuery.data ?? [], [runsQuery.data]);
  const scenarios = useMemo(() => scenariosQuery.data ?? [], [scenariosQuery.data]);

  const scenarioTitles = useMemo(
    () => new Map(scenarios.map((scenario) => [scenario.id, scenario.title])),
    [scenarios]
  );

  const stats = useMemo(() => {
    if (runs.length === 0) {
      return { average: null, covered: 0, regressions: 0, latest: null };
    }
    const average = runs.reduce((total, run) => total + run.total_score, 0) / runs.length;
    return {
      average,
      covered: new Set(runs.map((run) => run.scenario_id)).size,
      regressions: runs.filter((run) => run.regression_detected).length,
      latest: runs[0]?.created_at ?? null,
    };
  }, [runs]);

  if (runsQuery.isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (runsQuery.isError) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-md border border-primary/30 bg-primary/5 p-6 text-sm text-primary">
          {(runsQuery.error as Error)?.message || "Quality benchmarks require an admin session."}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="08"
          kicker="Quality / Benchmarks"
          title="Quality, held to account."
          description="Golden scenarios run through the full pipeline and scored against the deterministic rubric. Regressions surface immediately."
          meta={stats.latest ? `Latest ${new Date(stats.latest).toLocaleDateString()}` : "No baseline yet"}
        />

        <section className="grid grid-cols-2 gap-px border border-border bg-border lg:grid-cols-4">
          <Stat
            label="Average score"
            value={stats.average == null ? "—" : `${Math.round(stats.average * 100)}%`}
            tone={stats.average == null ? undefined : scoreTone(stats.average)}
            marked
          />
          <Stat label="Runs recorded" value={`${runs.length}`} />
          <Stat label="Scenarios covered" value={`${stats.covered} / ${scenarios.length || "—"}`} />
          <Stat
            label="Regressions"
            value={`${stats.regressions}`}
            tone={stats.regressions > 0 ? "text-primary" : undefined}
          />
        </section>

        <div className="grid gap-8 lg:grid-cols-3">
          <section className="space-y-5 lg:col-span-2">
            <SectionHeading index="01" title="Benchmark runs" meta="Newest first" />

            <div className="overflow-x-auto border-y border-border">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-border">
                  <tr className="font-mono text-[9px] uppercase tracking-[0.16em] text-secondary">
                    <th className="py-3 pr-4 font-normal">Scenario</th>
                    <th className="px-4 py-3 font-normal">Provider</th>
                    <th className="px-4 py-3 font-normal">Score</th>
                    <th className="px-4 py-3 font-normal">Regression</th>
                    <th className="px-4 py-3 font-normal">Date</th>
                    <th className="py-3 pl-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {runs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-16 text-center">
                        <p className="font-display text-2xl text-foreground">No runs on record.</p>
                        <p className="mt-1 text-sm text-secondary">
                          Trigger a scenario to establish a baseline.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    runs.map((run) => (
                      <tr key={run.id} className="transition-colors hover:bg-surface">
                        <td className="py-4 pr-4 font-display text-lg leading-tight text-foreground">
                          {scenarioTitles.get(run.scenario_id) ?? run.scenario_id}
                        </td>
                        <td className="px-4 py-4">
                          <span className="tag">{run.provider}</span>
                        </td>
                        <td className={cn("px-4 py-4 font-display text-xl tabular-nums", scoreTone(run.total_score))}>
                          {Math.round(run.total_score * 100)}%
                        </td>
                        <td className="px-4 py-4">
                          {run.regression_detected ? (
                            <span className="inline-flex items-center gap-1.5 font-mono text-2xs uppercase tracking-[0.12em] text-primary">
                              <ShieldAlert className="h-3.5 w-3.5" /> Detected
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-mono text-2xs uppercase tracking-[0.12em] text-accent">
                              <CheckCircle className="h-3.5 w-3.5" /> Stable
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 font-mono text-2xs tabular-nums text-secondary">
                          {new Date(run.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-4 pl-4 text-right">
                          <button
                            onClick={() => setSelectedRun(run)}
                            className="link-arrow text-primary"
                          >
                            Rubric
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <aside className="space-y-6">
            <section className="border border-border bg-surface p-5">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <RefreshCcw className="h-4 w-4 text-primary" />
                <h2 className="font-display text-2xl leading-none text-foreground">Trigger a run</h2>
              </div>
              <p className="pt-4 text-sm leading-relaxed text-secondary">
                Each run executes the full pipeline and checks the new score against the previous baseline.
              </p>

              {scenariosQuery.isLoading ? (
                <div className="flex items-center gap-2 py-4 font-mono text-2xs uppercase tracking-[0.14em] text-secondary">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading scenarios
                </div>
              ) : scenarios.length === 0 ? (
                <p className="mt-4 border border-dashed border-border px-3 py-4 text-xs text-secondary">
                  No benchmark scenarios are available on this deployment.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-border border-y border-border">
                  {scenarios.map((scenario, index) => (
                    <button
                      key={scenario.id}
                      onClick={() => {
                        setRunMessage(null);
                        runMutation.mutate(scenario.id);
                      }}
                      disabled={runMutation.isPending}
                      className="group flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="flex min-w-0 items-baseline gap-3">
                        <span className="font-mono text-[9px] text-secondary/60">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-foreground group-hover:text-primary">
                            {scenario.title}
                          </span>
                          <span className="block truncate text-xs text-secondary">{scenario.subtitle}</span>
                        </span>
                      </span>
                      {runMutation.isPending && runMutation.variables === scenario.id ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                      ) : (
                        <Target className="h-4 w-4 shrink-0 text-secondary/40 group-hover:text-primary" />
                      )}
                    </button>
                  ))}
                </div>
              )}

              {runMessage && (
                <p
                  className={cn(
                    "mt-4 border px-3 py-2 text-xs",
                    runMutation.isError
                      ? "border-primary/30 bg-primary/5 text-primary"
                      : "border-accent/30 bg-accent/5 text-accent"
                  )}
                >
                  {runMessage}
                </p>
              )}
            </section>

            <section className="border border-border bg-surface p-5">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <Activity className="h-4 w-4 text-primary" />
                <h2 className="font-display text-2xl leading-none text-foreground">The rubric</h2>
              </div>
              <ol className="divide-y divide-border/70">
                {[
                  "Correctness — architecture output present",
                  "Completeness — all pipeline stages produced",
                  "Traceability — requirement markers found",
                  "Governance — risk and compliance outputs",
                  "Cost reasoning — cost model produced",
                ].map((line, index) => (
                  <li key={line} className="flex gap-3 py-2.5 text-xs text-secondary">
                    <span className="font-mono text-[9px] text-primary">{String(index + 1).padStart(2, "0")}</span>
                    {line}
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
      </div>

      {selectedRun && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto border border-border bg-background p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <p className="font-mono text-2xs uppercase tracking-[0.18em] text-primary">Rubric / {selectedRun.provider}</p>
                <h2 className="mt-2 font-display text-3xl leading-none text-foreground">Evaluation rubric</h2>
                <p className="mt-2 font-mono text-2xs uppercase tracking-[0.12em] text-secondary">
                  {scenarioTitles.get(selectedRun.scenario_id) ?? selectedRun.scenario_id} ·{" "}
                  {new Date(selectedRun.created_at).toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => setSelectedRun(null)}
                className="font-mono text-2xs uppercase tracking-[0.14em] text-secondary transition-colors hover:text-foreground"
              >
                Close
              </button>
            </div>

            <div className="mt-5 flex items-center justify-between border border-border bg-surface p-4">
              <span className="font-mono text-2xs uppercase tracking-[0.16em] text-secondary">Total score</span>
              <span className={cn("stat-value text-4xl", scoreTone(selectedRun.total_score))}>
                {Math.round(selectedRun.total_score * 100)}%
              </span>
            </div>

            <div className="mt-5 divide-y divide-border border-y border-border">
              {Object.entries(selectedRun.scores ?? {}).map(([key, score]) => (
                <div key={key} className="py-4">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-lg capitalize text-foreground">{key.replace(/_/g, " ")}</span>
                    <span className="font-mono text-xs tabular-nums text-foreground">
                      {Math.round(Number(score) * 100)}%
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-secondary">
                    {selectedRun.reasoning?.[key] || "No reasoning recorded."}
                  </p>
                </div>
              ))}
            </div>

            {selectedRun.workflow_run_id && (
              <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.12em] text-secondary">
                Workflow run {selectedRun.workflow_run_id.slice(0, 8)}…
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone, marked }: { label: string; value: string; tone?: string; marked?: boolean }) {
  return (
    <div className={cn("min-w-0 bg-background p-5", marked && "border-l-2 border-l-primary")}>
      <p className="font-mono text-2xs uppercase tracking-[0.18em] text-secondary">{label}</p>
      <p className={cn("stat-value mt-3 text-3xl text-foreground", tone)}>{value}</p>
    </div>
  );
}
