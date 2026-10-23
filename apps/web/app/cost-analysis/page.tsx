"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { TrendingUp, Loader2, Search, ArrowUpRight, DollarSign, Lightbulb } from "lucide-react";
import { fetchProjects } from "@/lib/api";
import { cn } from "@/lib/utils";

type ProviderCost = {
  provider: string;
  monthly: number;
  annual: number;
  breakdown: Record<string, number>;
  drivers: string[];
  optimizations: string[];
};

type ProjectCost = {
  projectId: string;
  projectName: string;
  runId: string;
  monthly: number;
  annual: number;
  costEfficiency: number | null;
  providers: ProviderCost[];
};

export default function CostAnalysisPage() {
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });
  const [search, setSearch] = useState("");

  const projectCosts = useMemo<ProjectCost[]>(() => {
    return projects
      .map((project) => {
        const run = project.workflow_runs?.[0];
        if (!run) return null;

        const breakdown = run.cost_breakdown;
        const providers: ProviderCost[] = [];
        if (breakdown && typeof breakdown === "object") {
          for (const [key, value] of Object.entries(breakdown as Record<string, any>)) {
            if (!value || typeof value !== "object") continue;
            providers.push({
              provider: value.provider ?? key,
              monthly: Number(value.monthly_total ?? 0),
              annual: Number(value.annual_total ?? 0),
              breakdown: value.breakdown && typeof value.breakdown === "object" ? value.breakdown : {},
              drivers: Array.isArray(value.cost_drivers) ? value.cost_drivers : [],
              optimizations: Array.isArray(value.optimization_opportunities)
                ? value.optimization_opportunities
                : [],
            });
          }
        }

        const monthly = run.estimated_monthly_cost ?? providers.reduce((total, p) => total + p.monthly, 0);
        const annual = run.estimated_annual_cost ?? providers.reduce((total, p) => total + p.annual, 0);
        if (!monthly && !providers.length) return null;

        return {
          projectId: project.id,
          projectName: project.name,
          runId: run.id,
          monthly,
          annual,
          costEfficiency: run.cost_efficiency_score ?? null,
          providers,
        };
      })
      .filter((entry): entry is ProjectCost => entry !== null);
  }, [projects]);

  const filtered = projectCosts.filter((entry) =>
    entry.projectName.toLowerCase().includes(search.toLowerCase())
  );

  const totalMonthly = projectCosts.reduce((total, entry) => total + entry.monthly, 0);
  const totalAnnual = projectCosts.reduce((total, entry) => total + entry.annual, 0);
  const modeled = projectCosts.length;

  const serviceBreakdown = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const entry of projectCosts) {
      for (const provider of entry.providers) {
        for (const [key, value] of Object.entries(provider.breakdown)) {
          totals[key] = (totals[key] ?? 0) + Number(value ?? 0);
        }
      }
    }
    const sum = Object.values(totals).reduce((total, value) => total + value, 0);
    return Object.entries(totals)
      .map(([label, value]) => ({
        label,
        value: sum > 0 ? Math.round((value / sum) * 100) : 0,
        amount: value,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [projectCosts]);

  const optimizations = projectCosts.flatMap((entry) =>
    entry.providers.flatMap((provider) =>
      provider.optimizations.map((text) => ({ project: entry.projectName, text }))
    )
  );

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
              <TrendingUp className="h-3.5 w-3.5" />
              Cost
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Cost analysis</h1>
            <p className="mt-1 text-sm text-secondary">
              Estimates from the latest completed run of each project.
            </p>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Monthly total" value={`$${Math.round(totalMonthly).toLocaleString()}`} />
          <Stat label="Annual total" value={`$${Math.round(totalAnnual).toLocaleString()}`} />
          <Stat label="Projects modeled" value={`${modeled}`} />
          <Stat
            label="Providers"
            value={`${new Set(projectCosts.flatMap((entry) => entry.providers.map((p) => p.provider))).size}`}
          />
        </section>

        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/50" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search projects…"
                className="h-9 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
              />
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-6 py-16 text-center">
                <DollarSign className="mx-auto h-6 w-6 text-secondary/40" />
                <h2 className="mt-3 text-sm font-semibold text-foreground">
                  {search ? "No matching projects" : "No cost models yet"}
                </h2>
                <p className="mt-1 text-sm text-secondary">
                  {search ? "Try a different search term." : "Run a project pipeline to generate cost estimates."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-surface">
                {filtered.map((entry) => (
                  <Link
                    key={entry.projectId}
                    href={`/projects/${entry.projectId}?run=${entry.runId}&tab=cost`}
                    className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-secondary/5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{entry.projectName}</p>
                      <p className="truncate text-xs text-secondary">
                        {entry.providers.map((provider) => provider.provider).join(", ") || "No provider breakdown"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums text-foreground">
                        ${Math.round(entry.monthly).toLocaleString()}
                        <span className="text-xs font-normal text-secondary">/mo</span>
                      </p>
                      <p className="text-[10px] text-secondary/60">
                        ${Math.round(entry.annual).toLocaleString()}/yr
                      </p>
                    </div>
                    <div className="hidden w-20 text-right sm:block">
                      <p
                        className={cn(
                          "text-sm font-semibold tabular-nums",
                          entry.costEfficiency == null
                            ? "text-secondary"
                            : entry.costEfficiency >= 80
                              ? "text-green-500"
                              : entry.costEfficiency >= 60
                                ? "text-amber-500"
                                : "text-red-500"
                        )}
                      >
                        {entry.costEfficiency ?? "—"}
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-secondary/60">Efficiency</p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-secondary/40" />
                  </Link>
                ))}
              </div>
            )}
          </div>

          <aside className="space-y-5">
            <section className="rounded-xl border border-border bg-surface p-4">
              <h2 className="mb-3 text-sm font-semibold text-foreground">Service breakdown</h2>
              {serviceBreakdown.length === 0 ? (
                <p className="text-sm text-secondary">No provider breakdown available.</p>
              ) : (
                <div className="space-y-3">
                  {serviceBreakdown.map((item) => (
                    <div key={item.label}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="capitalize text-secondary">{item.label.replace(/_/g, " ")}</span>
                        <span className="font-medium text-foreground">{item.value}%</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary/10">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${item.value}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-border bg-surface p-4">
              <div className="mb-3 flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold text-foreground">Optimizations</h2>
              </div>
              {optimizations.length === 0 ? (
                <p className="text-sm text-secondary">No optimization opportunities recorded.</p>
              ) : (
                <ul className="space-y-2">
                  {optimizations.slice(0, 8).map((item, index) => (
                    <li key={index} className="text-sm text-secondary">
                      <span className="text-foreground">{item.text}</span>
                      <span className="block text-[11px] text-secondary/60">{item.project}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-xs font-medium text-secondary">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{value}</p>
    </div>
  );
}
