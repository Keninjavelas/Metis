"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, Activity, Target, ShieldAlert, CheckCircle, RefreshCcw, Loader2 } from "lucide-react";
import { fetchClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { useState } from "react";

export default function BenchmarksPage() {
  const queryClient = useQueryClient();
  const [selectedRun, setSelectedRun] = useState<any | null>(null);

  const { data: runs, isLoading } = useQuery({
    queryKey: ["benchmarks"],
    queryFn: () => fetchClient("/benchmarks"),
  });

  const runMutation = useMutation({
    mutationFn: (scenario_id: string) =>
      fetchClient("/benchmarks/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario_id }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["benchmarks"] });
    },
    onError: (error: any) => {
      alert(`Benchmark run failed: ${error.message}`);
    },
  });

  if (isLoading) {
    return (
      <div className="p-8 max-w-7xl mx-auto flex justify-center items-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const scenarios = [
    { id: "fintech-payment-gateway", title: "FinTech Payment Gateway" },
    { id: "healthcare-patient-platform", title: "Healthcare Patient Platform" },
    { id: "saas-analytics-platform", title: "SaaS Analytics Platform" },
  ];

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-black tracking-tight text-foreground flex items-center gap-3">
          <Target className="h-8 w-8 text-primary" />
          Architecture Quality Center
        </h1>
        <p className="text-secondary/80 text-lg">
          Evaluate AI-generated architectures against the benchmark corpus to detect regressions and assure quality.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-card rounded-xl border border-border overflow-hidden shadow-sm col-span-1 p-6">
          <p className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" /> Architect Approval Rate
          </p>
          <div className="flex items-baseline gap-2">
            <p className="text-4xl font-black text-green-500">70%</p>
            <p className="text-sm font-medium text-secondary">7 / 10 Approved (10% Rejected)</p>
          </div>
          <p className="text-xs text-secondary mt-4 bg-secondary/5 p-3 rounded-lg">
            Measures the percentage of generated golden outputs that pass manual expert review without requiring revisions.
          </p>
        </div>
        <div className="bg-card rounded-xl border border-border overflow-hidden shadow-sm col-span-1 p-6">
          <p className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 flex items-center gap-2">
            <Activity className="h-4 w-4" /> Corpus Coverage
          </p>
          <div className="flex items-baseline gap-2">
            <p className="text-4xl font-black text-primary">50%</p>
            <p className="text-sm font-medium text-secondary">10 / 20 Scenarios</p>
          </div>
        </div>
        <div className="bg-card rounded-xl border border-border overflow-hidden shadow-sm col-span-1 p-6">
          <p className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 flex items-center gap-2">
            <Target className="h-4 w-4" /> Avg Deterministic Score
          </p>
          <div className="flex items-baseline gap-2">
            <p className="text-4xl font-black text-green-500">86%</p>
            <p className="text-sm font-medium text-secondary">+35% from baseline</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-card rounded-xl border border-border overflow-hidden shadow-sm col-span-1 md:col-span-2">
          <div className="p-6 border-b border-border bg-card/50">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Activity className="h-5 w-5 text-primary" />
              Recent Benchmark Runs
            </h2>
          </div>
          <div className="p-0">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-secondary uppercase bg-secondary/10 border-b border-border">
                <tr>
                  <th className="px-6 py-4 font-bold">Scenario</th>
                  <th className="px-6 py-4 font-bold">Provider</th>
                  <th className="px-6 py-4 font-bold">Score</th>
                  <th className="px-6 py-4 font-bold">Regression</th>
                  <th className="px-6 py-4 font-bold">Date</th>
                  <th className="px-6 py-4"></th>
                </tr>
              </thead>
              <tbody>
                {runs?.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-secondary/60">
                      No benchmark runs found. Trigger a run to evaluate quality.
                    </td>
                  </tr>
                )}
                {runs?.map((run: any) => (
                  <tr key={run.id} className="border-b border-border hover:bg-secondary/5 transition-colors">
                    <td className="px-6 py-4 font-medium">{run.scenario_id}</td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 text-[10px] uppercase font-bold tracking-wider bg-primary/10 text-primary rounded-full">
                        {run.provider}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className={cn("text-xs font-bold px-2 py-1 rounded", run.total_score >= 0.8 ? "bg-green-500/20 text-green-600" : run.total_score >= 0.6 ? "bg-yellow-500/20 text-yellow-600" : "bg-destructive/20 text-destructive")}>
                          {(run.total_score * 100).toFixed(0)}%
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {run.regression_detected ? (
                        <span className="flex items-center gap-1 text-xs font-bold text-destructive">
                          <ShieldAlert className="h-3 w-3" /> Warning
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-xs font-medium text-green-500">
                          <CheckCircle className="h-3 w-3" /> Stable
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-secondary/60 text-xs">
                      {new Date(run.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button 
                        onClick={() => setSelectedRun(run)}
                        className="text-primary hover:underline text-xs font-bold"
                      >
                        View Rubric
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-primary/5 rounded-xl border border-primary/20 p-6">
            <h2 className="text-xl font-black text-primary mb-2 tracking-tight flex items-center gap-2">
              <RefreshCcw className="h-5 w-5" />
              Trigger Benchmark
            </h2>
            <p className="text-sm text-secondary/80 mb-6">
              Select a scenario to execute through the Metis orchestrator and grade using the LLM Evaluator.
            </p>
            
            <div className="space-y-3">
              {scenarios.map((scenario) => (
                <button
                  key={scenario.id}
                  onClick={() => runMutation.mutate(scenario.id)}
                  disabled={runMutation.isPending}
                  className="w-full text-left px-4 py-3 bg-card border border-border rounded-lg hover:border-primary hover:bg-secondary/5 transition-all flex justify-between items-center group disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="text-sm font-medium">{scenario.title}</span>
                  {runMutation.isPending && runMutation.variables === scenario.id ? (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  ) : (
                    <Target className="h-4 w-4 text-secondary/40 group-hover:text-primary transition-colors" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Rubric Modal */}
      {selectedRun && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card w-full max-w-2xl rounded-2xl border border-border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-border flex justify-between items-center bg-secondary/5">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                Evaluation Rubric
              </h2>
              <button 
                onClick={() => setSelectedRun(null)}
                className="text-secondary/60 hover:text-foreground text-sm font-medium"
              >
                Close
              </button>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="p-4 rounded-xl bg-secondary/5 border border-border">
                  <p className="text-xs text-secondary uppercase font-bold tracking-wider mb-1">Scenario</p>
                  <p className="font-medium text-sm">{selectedRun.scenario_id}</p>
                </div>
                <div className="p-4 rounded-xl bg-secondary/5 border border-border">
                  <p className="text-xs text-secondary uppercase font-bold tracking-wider mb-1">Total Score</p>
                  <p className={cn("font-black text-2xl", selectedRun.total_score >= 0.8 ? "text-green-500" : "text-yellow-500")}>
                    {(selectedRun.total_score * 100).toFixed(0)}%
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="font-bold text-sm uppercase text-secondary tracking-wider">Rubric Breakdown</h3>
                {Object.entries(selectedRun.scores).map(([key, score]: [string, any]) => (
                  <div key={key} className="p-4 rounded-lg border border-border bg-card">
                    <div className="flex justify-between items-center mb-2">
                      <span className="capitalize font-bold text-sm">{key.replace("_", " ")}</span>
                      <span className="font-mono text-sm">{(score * 100).toFixed(0)}%</span>
                    </div>
                    <p className="text-sm text-secondary/80 bg-secondary/10 p-3 rounded-md">
                      {selectedRun.reasoning[key] || "No reasoning provided."}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
