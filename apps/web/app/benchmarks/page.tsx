"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  CheckCircle,
  Loader2,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
  Target,
} from "lucide-react";
import { fetchClient } from "@/lib/api/client";
import { getDemoScenarios } from "@/lib/api/demo";
import { Badge, Button } from "@/components/ui";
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
  if (score >= 0.8) return "text-green-500";
  if (score >= 0.6) return "text-amber-500";
  return "text-red-500";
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
        <div className="max-w-md rounded-xl border border-red-500/20 bg-red-500/5 p-5 text-sm text-red-500">
          {(runsQuery.error as Error)?.message || "Quality benchmarks require an admin session."}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 lg:px-8">
        <header>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
            <ShieldCheck className="h-3.5 w-3.5" />
            Quality
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Architecture quality center</h1>
          <p className="mt-1 text-sm text-secondary">
            Run golden scenarios through the pipeline and score the outputs with the deterministic rubric.
          </p>
        </header>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="Average score"
            value={stats.average == null ? "—" : `${Math.round(stats.average * 100)}%`}
            tone={stats.average == null ? undefined : scoreTone(stats.average)}
          />
          <Stat label="Runs recorded" value={`${runs.length}`} />
          <Stat label="Scenarios covered" value={`${stats.covered} / ${scenarios.length || "—"}`} />
          <Stat
            label="Regressions"
            value={`${stats.regressions}`}
            tone={stats.regressions > 0 ? "text-red-500" : undefined}
          />
        </section>

        <div className="grid gap-5 lg:grid-cols-3">
          <section className="space-y-3 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Recent benchmark runs</h2>
              {stats.latest && (
                <span className="text-xs text-secondary">
                  Latest {new Date(stats.latest).toLocaleString()}
                </span>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-surface">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border/60 bg-secondary/5 text-[10px] uppercase tracking-wider text-secondary">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Scenario</th>
                      <th className="px-4 py-3 font-semibold">Provider</th>
                      <th className="px-4 py-3 font-semibold">Score</th>
                      <th className="px-4 py-3 font-semibold">Regression</th>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {runs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-sm text-secondary">
                          No benchmark runs yet. Trigger a scenario to establish a baseline.
                        </td>
                      </tr>
                    ) : (
                      runs.map((run) => (
                        <tr key={run.id} className="transition-colors hover:bg-secondary/5">
                          <td className="px-4 py-3 font-medium text-foreground">
                            {scenarioTitles.get(run.scenario_id) ?? run.scenario_id}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone="primary" className="text-[10px] uppercase">
                              {run.provider}
                            </Badge>
                          </td>
                          <td className={cn("px-4 py-3 font-semibold tabular-nums", scoreTone(run.total_score))}>
                            {Math.round(run.total_score * 100)}%
                          </td>
                          <td className="px-4 py-3">
                            {run.regression_detected ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-red-500">
                                <ShieldAlert className="h-3.5 w-3.5" /> Detected
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-green-500">
                                <CheckCircle className="h-3.5 w-3.5" /> Stable
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-secondary">
                            {new Date(run.created_at).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => setSelectedRun(run)}
                              className="text-xs font-medium text-primary hover:underline"
                            >
                              View rubric
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <aside className="space-y-4">
            <section className="rounded-xl border border-border bg-surface p-4">
              <div className="mb-3 flex items-center gap-2">
                <RefreshCcw className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold text-foreground">Trigger benchmark</h2>
              </div>
              <p className="mb-3 text-xs text-secondary">
                Each run executes the full pipeline for the selected scenario and records a regression check against
                the previous score.
              </p>

              {scenariosQuery.isLoading ? (
                <div className="flex items-center gap-2 py-3 text-xs text-secondary">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading scenarios…
                </div>
              ) : scenarios.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border px-3 py-4 text-xs text-secondary">
                  No benchmark scenarios are available on this deployment.
                </p>
              ) : (
                <div className="space-y-2">
                  {scenarios.map((scenario) => (
                    <button
                      key={scenario.id}
                      onClick={() => {
                        setRunMessage(null);
                        runMutation.mutate(scenario.id);
                      }}
                      disabled={runMutation.isPending}
                      className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-secondary/5 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">{scenario.title}</span>
                        <span className="block truncate text-[11px] text-secondary">{scenario.subtitle}</span>
                      </span>
                      {runMutation.isPending && runMutation.variables === scenario.id ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                      ) : (
                        <Target className="h-4 w-4 shrink-0 text-secondary/40" />
                      )}
                    </button>
                  ))}
                </div>
              )}

              {runMessage && (
                <p
                  className={cn(
                    "mt-3 rounded-lg px-3 py-2 text-xs",
                    runMutation.isError
                      ? "border border-red-500/20 bg-red-500/5 text-red-500"
                      : "border border-green-500/20 bg-green-500/5 text-green-600"
                  )}
                >
                  {runMessage}
                </p>
              )}
            </section>

            <section className="rounded-xl border border-border bg-surface p-4">
              <div className="mb-2 flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold text-foreground">Rubric</h2>
              </div>
              <ul className="space-y-1.5 text-xs text-secondary">
                <li>Correctness — architecture output present</li>
                <li>Completeness — all pipeline stages produced</li>
                <li>Traceability — requirement markers found</li>
                <li>Governance — risk and compliance outputs</li>
                <li>Cost reasoning — cost model produced</li>
              </ul>
            </section>
          </aside>
        </div>
      </div>

      {selectedRun && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-border/60 pb-4">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  Evaluation rubric
                </h2>
                <p className="mt-1 text-xs text-secondary">
                  {scenarioTitles.get(selectedRun.scenario_id) ?? selectedRun.scenario_id} ·{" "}
                  {new Date(selectedRun.created_at).toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => setSelectedRun(null)}
                className="text-sm font-medium text-secondary hover:text-foreground"
              >
                Close
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-lg border border-border bg-secondary/5 p-4">
              <span className="text-xs uppercase tracking-wider text-secondary">Total score</span>
              <span className={cn("text-2xl font-semibold tabular-nums", scoreTone(selectedRun.total_score))}>
                {Math.round(selectedRun.total_score * 100)}%
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {Object.entries(selectedRun.scores ?? {}).map(([key, score]) => (
                <div key={key} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium capitalize text-foreground">{key.replace(/_/g, " ")}</span>
                    <span className="font-mono text-xs text-foreground">{Math.round(Number(score) * 100)}%</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-secondary">
                    {selectedRun.reasoning?.[key] || "No reasoning recorded."}
                  </p>
                </div>
              ))}
            </div>

            {selectedRun.workflow_run_id && (
              <p className="mt-4 font-mono text-[11px] text-secondary">
                Workflow run {selectedRun.workflow_run_id.slice(0, 8)}…
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-xs font-medium text-secondary">{label}</p>
      <p className={cn("mt-2 text-2xl font-semibold tabular-nums text-foreground", tone)}>{value}</p>
    </div>
  );
}
