"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Search, Loader2, ChevronDown, ChevronRight, AlertCircle, CheckCircle2, XCircle } from "lucide-react";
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
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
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

        <div className="flex flex-wrap items-end justify-between gap-4 border-y border-border py-3">
          <div className="relative max-w-sm flex-1">
            <Search className="absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary/50" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search decisions…"
              aria-label="Search decision records"
              className="w-full border-b border-border bg-transparent py-2 pl-6 pr-3 text-xs text-foreground outline-none transition-colors placeholder:text-secondary/50 focus:border-primary"
            />
          </div>
          <span className="font-mono text-2xs uppercase tracking-[0.18em] text-secondary">
            {entries.length} recorded
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="border border-dashed border-border px-6 py-16 text-center">
            <span className="font-mono text-2xs uppercase tracking-[0.2em] text-secondary/50">00 / No records</span>
            <h2 className="mt-2 font-display text-xl text-foreground">
              {search ? "No matching decisions" : "No decisions recorded yet"}
            </h2>
            <p className="mt-1 text-sm text-secondary">
              {search
                ? "Try a different search term."
                : "Run a project pipeline to generate architecture decision records."}
            </p>
            {!search && (
              <Link href="/" className="link-arrow mt-4 font-mono text-[10px] uppercase tracking-[0.18em]">
                Go to projects
              </Link>
            )}
          </div>
        ) : (
          <div className="border-t border-border">
            {filtered.map((entry) => {
              const isOpen = expanded === entry.key;
              return (
                <section key={entry.key} className="border-b border-border bg-background transition-colors hover:bg-surface/30">
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : entry.key)}
                    className="flex w-full items-start gap-4 px-1 py-5 text-left"
                  >
                    {isOpen ? (
                      <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                    ) : (
                      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-xl leading-tight text-foreground">{entry.decision}</h2>
                        <span className="tag">
                          v{entry.runVersion}
                        </span>
                      </div>
                      {entry.context && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-secondary">{entry.context}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[9px] uppercase tracking-[0.14em] text-secondary/60">
                        <span>{entry.projectName}</span>
                        {entry.date && (
                          <span>
                            {new Date(entry.date).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="space-y-5 border-t border-border px-1 py-5 pl-9">
                      {entry.recommendation && (
                        <div>
                          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-secondary">Recommendation</p>
                          <p className="mt-1.5 border-l-2 border-primary bg-primary/[0.05] px-3 py-2 text-sm text-foreground">{entry.recommendation}</p>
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
                        className="link-arrow font-mono text-[10px] uppercase tracking-[0.18em]"
                      >
                        Open in project workspace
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
    <div>
      <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-secondary">{title}</p>
      <ul className="mt-1.5 space-y-1">
        {items.map((item, index) => (
          <li key={index} className="flex items-start gap-2 text-sm text-foreground">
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
