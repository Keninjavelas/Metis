"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Loader2, Search, ArrowUpRight, DollarSign, Lightbulb } from "lucide-react";
import { PageHeader, SectionHeading } from "@/components/editorial";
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
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="06"
          kicker="Cost / Estimate"
          title="Cost analysis."
          description="What the architecture costs to run. Figures come from the latest completed run of each project."
          meta={`${modeled} project${modeled === 1 ? "" : "s"} modeled`}
        />

        <section className="grid grid-cols-2 gap-px border border-border bg-border lg:grid-cols-4">
          <Stat label="Monthly total" value={`$${Math.round(totalMonthly).toLocaleString()}`} marked />
          <Stat label="Annual total" value={`$${Math.round(totalAnnual).toLocaleString()}`} />
          <Stat label="Projects modeled" value={`${modeled}`} />
          <Stat
            label="Providers"
            value={`${new Set(projectCosts.flatMap((entry) => entry.providers.map((p) => p.provider))).size}`}
          />
        </section>

        <div className="grid gap-8 lg:grid-cols-3">
          <section className="space-y-5 lg:col-span-2">
            <SectionHeading index="01" title="Portfolio ledger" meta="Monthly / annual" />

            <div className="relative max-w-sm">
              <Search className="absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/50" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search projects"
                className="input-line pl-7"
              />
            </div>

            {filtered.length === 0 ? (
              <div className="border border-dashed border-border px-6 py-16 text-center">
                <DollarSign className="mx-auto h-6 w-6 text-secondary/40" />
                <h2 className="mt-3 font-display text-2xl text-foreground">
                  {search ? "No matching projects." : "No cost models yet."}
                </h2>
                <p className="mt-1 text-sm text-secondary">
                  {search ? "Try a different search term." : "Run a project pipeline to generate cost estimates."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border border-y border-border">
                {filtered.map((entry) => (
                  <Link
                    key={entry.projectId}
                    href={`/projects/${entry.projectId}?run=${entry.runId}&tab=cost`}
                    className="group flex items-center gap-4 py-4 transition-colors hover:bg-surface"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-xl leading-tight text-foreground">
                        {entry.projectName}
                      </p>
                      <p className="mt-1 truncate font-mono text-2xs uppercase tracking-[0.12em] text-secondary">
                        {entry.providers.map((provider) => provider.provider).join(" / ") || "No provider breakdown"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-sm tabular-nums text-foreground">
                        ${Math.round(entry.monthly).toLocaleString()}
                        <span className="text-2xs text-secondary">/mo</span>
                      </p>
                      <p className="mt-0.5 font-mono text-2xs tabular-nums text-secondary/70">
                        ${Math.round(entry.annual).toLocaleString()}/yr
                      </p>
                    </div>
                    <div className="hidden w-20 shrink-0 text-right sm:block">
                      <p
                        className={cn(
                          "font-display text-xl tabular-nums leading-none",
                          entry.costEfficiency == null
                            ? "text-secondary"
                            : entry.costEfficiency >= 80
                              ? "text-accent"
                              : entry.costEfficiency >= 60
                                ? "text-amber-500"
                                : "text-primary"
                        )}
                      >
                        {entry.costEfficiency ?? "—"}
                      </p>
                      <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-secondary/60">
                        Efficiency
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-secondary/40 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
                  </Link>
                ))}
              </div>
            )}
          </section>

          <aside className="space-y-6">
            <section className="border border-border bg-surface p-5">
              <div className="flex items-baseline justify-between border-b border-border pb-3">
                <h2 className="font-display text-2xl leading-none text-foreground">Service mix</h2>
                <span className="font-mono text-2xs uppercase tracking-[0.16em] text-secondary">Share</span>
              </div>
              {serviceBreakdown.length === 0 ? (
                <p className="pt-4 text-sm text-secondary">No provider breakdown available.</p>
              ) : (
                <div className="space-y-4 pt-4">
                  {serviceBreakdown.map((item) => (
                    <div key={item.label}>
                      <div className="flex items-center justify-between font-mono text-2xs uppercase tracking-[0.12em]">
                        <span className="text-secondary">{item.label.replace(/_/g, " ")}</span>
                        <span className="text-foreground">{item.value}%</span>
                      </div>
                      <div className="mt-2 h-px bg-border">
                        <div className="h-px bg-primary" style={{ width: `${item.value}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="border border-border bg-surface p-5">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <Lightbulb className="h-4 w-4 text-primary" />
                <h2 className="font-display text-2xl leading-none text-foreground">Optimizations</h2>
              </div>
              {optimizations.length === 0 ? (
                <p className="pt-4 text-sm text-secondary">No optimization opportunities recorded.</p>
              ) : (
                <ul className="divide-y divide-border/70">
                  {optimizations.slice(0, 8).map((item, index) => (
                    <li key={index} className="py-3">
                      <span className="block font-mono text-[9px] uppercase tracking-[0.16em] text-primary">
                        {String(index + 1).padStart(2, "0")} / {item.project}
                      </span>
                      <span className="mt-1 block text-sm text-foreground">{item.text}</span>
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

function Stat({ label, value, marked }: { label: string; value: string; marked?: boolean }) {
  return (
    <div className={cn("min-w-0 bg-background p-5", marked && "relative")}>
      <p className="font-mono text-2xs uppercase tracking-[0.18em] text-secondary">{label}</p>
      <p className={cn("stat-value mt-3 text-3xl", marked ? "text-primary" : "text-foreground")}>{value}</p>
    </div>
  );
}
