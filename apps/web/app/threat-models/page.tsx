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
  if (normalized === "high") return "bg-amber-500/10 text-amber-400 border-amber-500/30";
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
      <div className="flex flex-1 items-center justify-center bg-background">
        <span className="flex items-center gap-2 text-[13px] text-secondary">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading threat inventory
        </span>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-8 px-5 py-10 lg:px-8 lg:py-14">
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

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Threats" value={threats.length} />
          <Stat label="High / critical" value={highOrCritical} tone="text-primary" />
          <Stat label="With mitigation" value={withMitigation} tone="text-accent" />
          <Stat label="Projects covered" value={coveredProjects} />
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="min-w-0 space-y-4 lg:col-span-2">
            <div className="relative max-w-sm">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/50" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search threats…"
                aria-label="Search threats"
                className="h-10 w-full rounded-xl border border-border bg-surface pl-10 pr-3 text-[13px] text-foreground shadow-xs outline-none transition-all placeholder:text-secondary/45 focus:border-primary/50 focus:ring-4 focus:ring-primary/10"
              />
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-16 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <h2 className="mt-4 font-display text-2xl text-foreground">
                  {search ? "No matching threats" : "No threat models yet"}
                </h2>
                <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-secondary">
                  {search ? "Try a different search term." : "Run a project pipeline to generate the threat inventory."}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filtered.map((threat) => (
                  <article
                    key={threat.key}
                    className="rounded-2xl border border-border bg-surface p-5 shadow-card transition-all duration-200 hover:border-foreground/15 hover:shadow-card-hover"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-lg leading-snug text-foreground">{threat.title}</h2>
                          <span
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em]",
                              severityClass(threat.severity)
                            )}
                          >
                            {threat.severity}
                          </span>
                        </div>
                        {threat.description && (
                          <p className="mt-1.5 text-[13px] leading-relaxed text-secondary">{threat.description}</p>
                        )}
                      </div>
                      <Link
                        href={`/projects/${threat.projectId}?run=${threat.runId}&tab=risks`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-secondary transition-colors hover:border-primary/30 hover:text-primary"
                      >
                        {threat.projectName}
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>

                    <div className="mt-4 grid gap-3 border-t border-border/70 pt-4 text-[12px] text-secondary sm:grid-cols-2">
                      <div className="flex items-start gap-2">
                        <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary/50" />
                        <span>
                          <span className="font-medium text-foreground">Likelihood:</span> {threat.likelihood} ·{" "}
                          <span className="font-medium text-foreground">Impact:</span> {threat.impact}
                        </span>
                      </div>
                      {threat.ownership && (
                        <div className="flex items-start gap-2">
                          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary/50" />
                          <span>
                            <span className="font-medium text-foreground">Owner:</span> {threat.ownership}
                          </span>
                        </div>
                      )}
                      {threat.detection && (
                        <div className="flex items-start gap-2 sm:col-span-2">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary/50" />
                          <span>
                            <span className="font-medium text-foreground">Detection:</span> {threat.detection}
                          </span>
                        </div>
                      )}
                      {threat.mitigation && (
                        <div className="flex items-start gap-2 sm:col-span-2">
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
                          <span key={tag} className="tag">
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
            <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-xl text-foreground">Risk matrix</h2>
                <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-secondary/60">Impact ↓</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {["high", "medium", "low"].map((impact) =>
                  ["low", "medium", "high"].map((likelihood) => {
                    const count = matrix[`${likelihood}:${impact}`] ?? 0;
                    return (
                      <div
                        key={`${likelihood}:${impact}`}
                        className={cn(
                          "flex aspect-square flex-col items-center justify-center rounded-lg border border-border/50 text-center",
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
              <p className="mt-2.5 text-[10px] font-medium uppercase tracking-[0.08em] text-secondary/60">Likelihood →</p>
            </section>

            <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
              <h2 className="mb-1 font-display text-xl text-foreground">Coverage by project</h2>
              <p className="mb-4 text-[11px] text-secondary">Threats recorded in the latest run.</p>
              <div className="space-y-2.5">
                {Array.from(new Set(threats.map((threat) => threat.projectId))).map((projectId) => {
                  const projectThreats = threats.filter((threat) => threat.projectId === projectId);
                  return (
                    <div key={projectId} className="flex items-center justify-between gap-3 text-[12px]">
                      <span className="truncate text-secondary">{projectThreats[0].projectName}</span>
                      <span className="shrink-0 rounded-full bg-background px-2 py-0.5 font-semibold tabular-nums text-foreground">
                        {projectThreats.length}
                      </span>
                    </div>
                  );
                })}
                {threats.length === 0 && <p className="text-[13px] text-secondary">No covered projects yet.</p>}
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
    <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
      <p className="text-[12px] font-medium text-secondary">{label}</p>
      <p className={cn("stat-value mt-2 text-3xl text-foreground", tone)}>{value}</p>
    </div>
  );
}
