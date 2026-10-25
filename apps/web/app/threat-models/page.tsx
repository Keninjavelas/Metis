"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ShieldCheck, Search, Loader2, Target, Lock, AlertTriangle, ArrowUpRight } from "lucide-react";
import { PageHeader } from "@/components/editorial";
import { fetchProjects } from "@/lib/api";
import { cn } from "@/lib/utils";

type ThreatEntry = {
  key: string;
  projectId: string;
  projectName: string;
  runId: string;
  title: string;
  description: string;
  likelihood: string;
  impact: string;
  severity: string;
  detection: string;
  mitigation: string;
  ownership: string;
  mapping: string[];
};

const LEVELS = ["low", "medium", "high"];

function severityClass(severity: string) {
  const normalized = severity.toLowerCase();
  if (normalized === "critical") return "bg-primary/10 text-primary border-primary/30";
  if (normalized === "high") return "bg-amber-500/10 text-amber-600 border-amber-500/30";
  if (normalized === "medium") return "bg-secondary/10 text-secondary border-border";
  return "bg-secondary/5 text-secondary/70 border-border";
}

function cellTone(count: number) {
  if (count === 0) return "bg-secondary/5 text-secondary/40";
  if (count >= 3) return "bg-primary/30 text-foreground";
  if (count === 2) return "bg-amber-500/25 text-foreground";
  return "bg-accent/15 text-foreground";
}

export default function ThreatModelsPage() {
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });
  const [search, setSearch] = useState("");

  const threats = useMemo<ThreatEntry[]>(() => {
    return projects.flatMap((project) =>
      (project.workflow_runs ?? []).flatMap((run) => {
        const inventory = run.threat_model?.threat_inventory;
        if (!Array.isArray(inventory)) return [];
        return inventory.map((threat: any, index: number) => ({
          key: `${run.id}-${index}`,
          projectId: project.id,
          projectName: project.name,
          runId: run.id,
          title: threat.title ?? `Threat ${index + 1}`,
          description: threat.description ?? "",
          likelihood: (threat.likelihood ?? "unknown").toLowerCase(),
          impact: (threat.impact ?? "unknown").toLowerCase(),
          severity: (threat.severity ?? "unknown").toLowerCase(),
          detection: threat.detection_strategy ?? "",
          mitigation: threat.mitigation_strategy ?? "",
          ownership: threat.ownership ?? "",
          mapping: Array.isArray(threat.mapping) ? threat.mapping : [],
        }));
      })
    );
  }, [projects]);

  const filtered = threats.filter((threat) => {
    const haystack = `${threat.title} ${threat.description} ${threat.projectName} ${threat.mapping.join(" ")}`.toLowerCase();
    return haystack.includes(search.toLowerCase());
  });

  const highOrCritical = threats.filter((threat) => threat.severity === "high" || threat.severity === "critical").length;
  const withMitigation = threats.filter((threat) => threat.mitigation).length;
  const coveredProjects = new Set(threats.map((threat) => threat.projectId)).size;

  const matrix = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const threat of threats) {
      if (!LEVELS.includes(threat.likelihood) || !LEVELS.includes(threat.impact)) continue;
      const key = `${threat.likelihood}:${threat.impact}`;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [threats]);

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
        <PageHeader
          index="01"
          kicker="Security"
          title={
            <>
              Threat <em className="text-primary">models.</em>
            </>
          }
          description={`${threats.length} threat${threats.length === 1 ? "" : "s"} across ${coveredProjects} project${coveredProjects === 1 ? "" : "s"}.`}
          meta="STRIDE inventory"
        />

        <section className="grid grid-cols-2 gap-px border border-border bg-border lg:grid-cols-4">
          <Stat label="Threats" value={threats.length} />
          <Stat label="High / critical" value={highOrCritical} tone="text-primary" />
          <Stat label="With mitigation" value={withMitigation} tone="text-accent" />
          <Stat label="Projects covered" value={coveredProjects} />
        </section>

        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <div className="relative max-w-sm">
              <Search className="absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary/50" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search threats…"
                className="w-full border-b border-border bg-transparent py-2 pl-6 pr-3 text-xs text-foreground outline-none transition-colors placeholder:text-secondary/50 focus:border-primary"
              />
            </div>

            {filtered.length === 0 ? (
              <div className="border border-dashed border-border px-6 py-16 text-center">
                <ShieldCheck className="mx-auto h-6 w-6 text-secondary/40" />
                <h2 className="mt-2 font-display text-xl text-foreground">
                  {search ? "No matching threats" : "No threat models yet"}
                </h2>
                <p className="mt-1 text-sm text-secondary">
                  {search ? "Try a different search term." : "Run a project pipeline to generate the threat inventory."}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filtered.map((threat) => (
                  <article key={threat.key} className="border border-border bg-background p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-lg leading-tight text-foreground">{threat.title}</h2>
                          <span
                            className={cn(
                              "rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase",
                              severityClass(threat.severity)
                            )}
                          >
                            {threat.severity}
                          </span>
                        </div>
                        {threat.description && (
                          <p className="mt-1 text-sm text-secondary">{threat.description}</p>
                        )}
                      </div>
                      <Link
                        href={`/projects/${threat.projectId}?run=${threat.runId}&tab=risks`}
                        className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        {threat.projectName}
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>

                    <div className="mt-3 grid gap-2 text-xs text-secondary sm:grid-cols-2">
                      <div className="flex items-start gap-1.5">
                        <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary/50" />
                        <span>
                          <span className="font-medium text-foreground">Likelihood:</span> {threat.likelihood} ·{" "}
                          <span className="font-medium text-foreground">Impact:</span> {threat.impact}
                        </span>
                      </div>
                      {threat.ownership && (
                        <div className="flex items-start gap-1.5">
                          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary/50" />
                          <span>
                            <span className="font-medium text-foreground">Owner:</span> {threat.ownership}
                          </span>
                        </div>
                      )}
                      {threat.detection && (
                        <div className="flex items-start gap-1.5 sm:col-span-2">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary/50" />
                          <span>
                            <span className="font-medium text-foreground">Detection:</span> {threat.detection}
                          </span>
                        </div>
                      )}
                      {threat.mitigation && (
                        <div className="flex items-start gap-1.5 sm:col-span-2">
                          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                          <span>
                            <span className="font-medium text-foreground">Mitigation:</span> {threat.mitigation}
                          </span>
                        </div>
                      )}
                    </div>

                    {threat.mapping.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {threat.mapping.map((tag) => (
                          <span
                            key={tag}
                            className="tag"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>

          <aside className="space-y-5">
            <section className="border border-border bg-background p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-xl text-foreground">Risk matrix</h2>
                <span className="text-[10px] uppercase tracking-wider text-secondary/60">Impact ↓</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {["high", "medium", "low"].map((impact) =>
                  ["low", "medium", "high"].map((likelihood) => {
                    const count = matrix[`${likelihood}:${impact}`] ?? 0;
                    return (
                      <div
                        key={`${likelihood}:${impact}`}
                        className={cn(
                          "flex aspect-square flex-col items-center justify-center border border-border/60 text-center",
                          cellTone(count)
                        )}
                        title={`Likelihood ${likelihood}, impact ${impact}`}
                      >
                        <span className="text-lg font-semibold tabular-nums">{count}</span>
                        <span className="text-[9px] uppercase tracking-wide opacity-70">{likelihood}</span>
                      </div>
                    );
                  })
                )}
              </div>
              <p className="mt-2 text-[10px] uppercase tracking-wider text-secondary/60">Likelihood →</p>
            </section>

            <section className="border border-border bg-background p-4">
              <h2 className="mb-3 font-display text-xl text-foreground">Coverage by project</h2>
              <div className="space-y-2">
                {Array.from(new Set(threats.map((threat) => threat.projectId))).map((projectId) => {
                  const projectThreats = threats.filter((threat) => threat.projectId === projectId);
                  return (
                    <div key={projectId} className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate text-secondary">{projectThreats[0].projectName}</span>
                      <span className="shrink-0 font-semibold tabular-nums text-foreground">
                        {projectThreats.length}
                      </span>
                    </div>
                  );
                })}
                {threats.length === 0 && <p className="text-sm text-secondary">No covered projects yet.</p>}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="border border-border bg-background p-4">
      <p className="text-xs font-medium text-secondary">{label}</p>
      <p className={cn("mt-2 text-2xl font-semibold tabular-nums text-foreground", tone)}>{value}</p>
    </div>
  );
}
