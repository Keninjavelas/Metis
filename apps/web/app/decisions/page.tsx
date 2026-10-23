"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Boxes, Search, Loader2, ChevronDown, ChevronRight, AlertCircle, CheckCircle2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui";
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
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 lg:px-8">
        <header>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
            <Boxes className="h-3.5 w-3.5" />
            Architecture decisions
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Decision records</h1>
          <p className="mt-1 text-sm text-secondary">
            {entries.length} decision{entries.length === 1 ? "" : "s"} across {projectsWithDecisions} project
            {projectsWithDecisions === 1 ? "" : "s"}.
          </p>
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/50" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search decisions…"
              className="h-9 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
            />
          </div>
          <Badge tone="primary">{entries.length} recorded</Badge>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-6 py-16 text-center">
            <Boxes className="mx-auto h-6 w-6 text-secondary/40" />
            <h2 className="mt-3 text-sm font-semibold text-foreground">
              {search ? "No matching decisions" : "No decisions recorded yet"}
            </h2>
            <p className="mt-1 text-sm text-secondary">
              {search
                ? "Try a different search term."
                : "Run a project pipeline to generate architecture decision records."}
            </p>
            {!search && (
              <Link href="/" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
                Go to projects
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((entry) => {
              const isOpen = expanded === entry.key;
              return (
                <section key={entry.key} className="overflow-hidden rounded-xl border border-border bg-surface">
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : entry.key)}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/5"
                  >
                    {isOpen ? (
                      <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                    ) : (
                      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-semibold text-foreground">{entry.decision}</h2>
                        <span className="rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold uppercase text-secondary">
                          v{entry.runVersion}
                        </span>
                      </div>
                      {entry.context && <p className="mt-1 line-clamp-2 text-sm text-secondary">{entry.context}</p>}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secondary/70">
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
                    <div className="space-y-4 border-t border-border/60 px-4 py-4 pl-11">
                      {entry.recommendation && (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">Recommendation</p>
                          <p className="mt-1 text-sm text-foreground">{entry.recommendation}</p>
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
                        className="inline-block text-xs font-medium text-primary hover:underline"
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
      <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">{title}</p>
      <ul className="mt-1.5 space-y-1">
        {items.map((item, index) => (
          <li key={index} className="flex items-start gap-2 text-sm text-foreground">
            <Icon
              className={cn(
                "mt-0.5 h-3.5 w-3.5 shrink-0",
                tone === "green" ? "text-green-500" : tone === "red" ? "text-red-500" : "text-secondary/50"
              )}
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
