"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Search, Loader2, ChevronDown, ChevronRight, AlertCircle, CheckCircle2, XCircle, FileText } from "lucide-react";
import { PageHeader } from "@/components/editorial";
import { fetchProjects } from "@/lib/api";
import { cn } from "@/lib/utils";

type DecisionEntry = {
  key: string;
  projectId: string;
  projectName: string;
  runId: string;
  runVersion: number;
  date: string | null;
  decision: string;
  context: string;
  alternatives: string[];
  pros: string[];
  cons: string[];
  rejected: string[];
  recommendation: string;
  consequences: string[];
};

export default function DecisionsPage() {
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const entries = useMemo<DecisionEntry[]>(() => {
    return projects.flatMap((project) =>
      (project.workflow_runs ?? []).flatMap((run) =>
        (run.adrs ?? []).map((adr: any, index: number) => ({
          key: `${run.id}-${index}`,
          projectId: project.id,
          projectName: project.name,
          runId: run.id,
          runVersion: (run as any).version ?? 1,
          date: run.completed_at ?? run.started_at ?? null,
          decision: adr.decision ?? adr.title ?? `Decision ${index + 1}`,
          context: adr.context ?? "",
          alternatives: adr.alternatives_considered ?? adr.alternatives ?? [],
          pros: adr.pros ?? [],
          cons: adr.cons ?? [],
          rejected: adr.rejected_alternatives ?? [],
          recommendation: adr.final_recommendation ?? adr.recommendation ?? "",
          consequences: adr.expected_consequences ?? [],
        }))
      )
    );
  }, [projects]);

  const filtered = entries.filter((entry) => {
    const haystack = `${entry.decision} ${entry.context} ${entry.projectName}`.toLowerCase();
    return haystack.includes(search.toLowerCase());
  });

  const projectsWithDecisions = new Set(entries.map((entry) => entry.projectId)).size;

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center bg-background">
        <span className="flex items-center gap-2 text-[13px] text-secondary">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading decisions
        </span>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-5xl space-y-8 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="01"
          kicker="Architecture decisions"
          title={
            <>
              Decision <em className="text-primary">records.</em>
            </>
          }
          description={`${entries.length} decision${entries.length === 1 ? "" : "s"} across ${projectsWithDecisions} project${projectsWithDecisions === 1 ? "" : "s"}.`}
          meta="ADR ledger"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/50" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search decisions…"
              aria-label="Search decision records"
              className="h-10 w-full rounded-xl border border-border bg-surface pl-10 pr-3 text-[13px] text-foreground shadow-xs outline-none transition-all placeholder:text-secondary/45 focus:border-primary/50 focus:ring-4 focus:ring-primary/10"
            />
          </div>
          <span className="text-[11px] font-medium text-secondary">
            {filtered.length} of {entries.length} shown
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-16 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <FileText className="h-5 w-5" />
            </span>
            <h2 className="mt-4 font-display text-2xl text-foreground">
              {search ? "No matching decisions" : "No decisions recorded yet"}
            </h2>
            <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-secondary">
              {search
                ? "Try a different search term."
                : "Run a project pipeline to generate architecture decision records."}
            </p>
            {!search && (
              <Link
                href="/"
                className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-[12px] font-semibold text-foreground transition-colors hover:border-foreground/25"
              >
                Go to projects
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((entry) => {
              const isOpen = expanded === entry.key;
              return (
                <section
                  key={entry.key}
                  className={`overflow-hidden rounded-2xl border bg-surface transition-all duration-200 ${
                    isOpen ? "border-primary/30 shadow-card-hover" : "border-border shadow-card hover:border-foreground/15"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : entry.key)}
                    aria-expanded={isOpen}
                    className="flex w-full items-start gap-3 p-5 text-left"
                  >
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                        isOpen ? "bg-primary/10 text-primary" : "bg-foreground/[0.04] text-secondary"
                      }`}
                    >
                      {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg leading-snug text-foreground">{entry.decision}</h2>
                        <span className="tag">v{entry.runVersion}</span>
                      </div>
                      {entry.context && <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-secondary">{entry.context}</p>}
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-secondary/70">
                        <span className="font-medium text-foreground/70">{entry.projectName}</span>
                        {entry.date && (
                          <>
                            <span className="h-0.5 w-0.5 rounded-full bg-secondary/50" aria-hidden />
                            <span>
                              {new Date(entry.date).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="space-y-5 border-t border-border bg-background/40 px-5 py-5">
                      {entry.recommendation && (
                        <div className="rounded-xl border border-primary/20 bg-primary/[0.04] p-4">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-primary">Recommendation</p>
                          <p className="mt-1.5 text-[13px] leading-relaxed text-foreground">{entry.recommendation}</p>
                        </div>
                      )}

                      <div className="grid gap-4 md:grid-cols-2">
                        <DecisionList title="Pros" tone="green" items={entry.pros} />
                        <DecisionList title="Cons" tone="red" items={entry.cons} />
                      </div>

                      {entry.alternatives.length > 0 && (
                        <DecisionList title="Alternatives considered" tone="neutral" items={entry.alternatives} />
                      )}
                      {entry.rejected.length > 0 && (
                        <DecisionList title="Rejected alternatives" tone="neutral" items={entry.rejected} />
                      )}
                      {entry.consequences.length > 0 && (
                        <DecisionList title="Expected consequences" tone="neutral" items={entry.consequences} />
                      )}

                      <Link
                        href={`/projects/${entry.projectId}?run=${entry.runId}&tab=decisions`}
                        className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-primary hover:underline"
                      >
                        Open in project workspace
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function DecisionList({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: "green" | "red" | "neutral";
}) {
  if (items.length === 0) return null;
  const Icon = tone === "green" ? CheckCircle2 : tone === "red" ? XCircle : AlertCircle;
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-secondary">{title}</p>
      <ul className="mt-2.5 space-y-1.5">
        {items.map((item, index) => (
          <li key={index} className="flex items-start gap-2 text-[13px] leading-relaxed text-foreground">
            <Icon
              className={cn(
                "mt-0.5 h-3.5 w-3.5 shrink-0",
                tone === "green" ? "text-accent" : tone === "red" ? "text-primary" : "text-secondary/50"
              )}
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
