"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  GitMerge,
  Loader2,
  MinusCircle,
  PlusCircle,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { PageHeader, SectionHeading } from "@/components/editorial";
import { Button } from "@/components/ui";
import { getWorkflowDiff, listProjectVersions } from "@/lib/api/workflows";
import { cn } from "@/lib/utils";

export default function ArchitectureDiffPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const projectId = params.id as string;

  const toId = searchParams.get("to");
  const fromId = searchParams.get("from");

  const { data: versions, isLoading: versionsLoading } = useQuery({
    queryKey: ["project-versions", projectId],
    queryFn: () => listProjectVersions(projectId),
  });

  useEffect(() => {
    if (versions && versions.length >= 2 && (!fromId || !toId)) {
      const vTo = versions[versions.length - 1];
      const vFrom = versions[versions.length - 2];
      router.replace(`/projects/${projectId}/diff?from=${vFrom.id}&to=${vTo.id}`);
    }
  }, [versions, fromId, toId, projectId, router]);

  const {
    data: diffData,
    isLoading: diffLoading,
    isError: diffError,
  } = useQuery({
    queryKey: ["workflow-diff", fromId, toId],
    queryFn: () => getWorkflowDiff(fromId!, toId!),
    enabled: !!fromId && !!toId,
  });

  if (versionsLoading || diffLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!versions || versions.length < 2) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 py-20">
        <div className="max-w-md rounded-2xl border border-border bg-surface p-10 text-center shadow-card">
          <GitMerge className="mx-auto h-8 w-8 text-secondary/30" />
          <h2 className="mt-5 font-display text-3xl leading-none text-foreground">Not enough versions.</h2>
          <p className="mt-3 text-sm text-secondary">
            You need at least two workflow runs before the architecture can be compared.
          </p>
          <Button asChild variant="outline" className="mt-6">
            <Link href={`/projects/${projectId}`}>Back to project</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (diffError) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 py-20">
        <div className="max-w-md rounded-2xl border border-border bg-surface p-10 text-center shadow-card">
          <GitMerge className="mx-auto h-8 w-8 text-secondary/30" />
          <h2 className="mt-5 font-display text-3xl leading-none text-foreground">Diff unavailable.</h2>
          <p className="mt-3 text-sm text-secondary">
            The selected runs could not be compared. They may belong to different projects.
          </p>
          <Button asChild variant="outline" className="mt-6">
            <Link href={`/projects/${projectId}`}>Back to project</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!diffData) return null;

  const { diff, from_version, to_version } = diffData;

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="13"
          kicker="Project / Compare"
          title="Architecture diff."
          description={`Version ${from_version} against version ${to_version}. Structural, security, and cost movement in one record.`}
          meta={`v${from_version} → v${to_version}`}
          actions={
            <Button asChild variant="outline">
              <Link href={`/projects/${projectId}`}>Exit diff</Link>
            </Button>
          }
        />

        <div className="grid gap-10 lg:grid-cols-12">
          <div className="space-y-10 lg:col-span-7">
            <section className="space-y-5">
              <SectionHeading index="01" title="Topology changes" meta="Added / removed" />
              <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
                {diff.added_services?.length === 0 && diff.removed_services?.length === 0 ? (
                  <p className="px-5 py-10 text-center text-sm text-secondary">
                    No structural changes between these versions.
                  </p>
                ) : (
                  <div className="divide-y divide-border">
                    {diff.added_services?.map((svc: string) => (
                      <div key={`added-${svc}`} className="flex items-center gap-4 px-5 py-4">
                        <PlusCircle className="h-4 w-4 shrink-0 text-accent" />
                        <span className="flex-1 font-display text-xl leading-tight text-foreground">{svc}</span>
                        <span className="rounded-full bg-accent/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-accent">Added</span>
                      </div>
                    ))}
                    {diff.removed_services?.map((svc: string) => (
                      <div key={`removed-${svc}`} className="flex items-center gap-4 px-5 py-4">
                        <MinusCircle className="h-4 w-4 shrink-0 text-primary" />
                        <span className="flex-1 font-display text-xl leading-tight text-foreground line-through decoration-primary/40">
                          {svc}
                        </span>
                        <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-primary">Removed</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-5">
              <SectionHeading index="02" title="Threat landscape" meta="Security delta" />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-border bg-surface p-6 shadow-card">
                  <p className="stat-value text-5xl text-primary">+{diff.threats_added}</p>
                  <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">
                    New threats introduced
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-surface p-6 shadow-card">
                  <p className="stat-value text-5xl text-accent">-{diff.threats_removed}</p>
                  <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">
                    Threats mitigated
                  </p>
                </div>
              </div>
            </section>
          </div>

          <div className="space-y-10 lg:col-span-5">
            <section className="space-y-5">
              <SectionHeading index="03" title="Score impact" meta="Before → after" />
              <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
                {Object.keys(diff.score_changes || {}).length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-secondary">No score changes.</p>
                ) : (
                  <div className="divide-y divide-border">
                    {Object.entries(diff.score_changes).map(([metric, change]: any) => {
                    const diffVal = change.to - change.from;
                    const isPositive = diffVal > 0;
                    return (
                      <div key={metric} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                        <span className="font-display text-lg capitalize text-foreground">
                          {metric.replace(/_/g, " ")}
                        </span>
                        <div className="flex items-center gap-2.5 font-mono text-xs">
                          <span className="text-secondary line-through">{change.from}</span>
                          <ArrowRight className="h-3 w-3 text-secondary/40" />
                          <span className="font-medium text-foreground">{change.to}</span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                              isPositive ? "bg-accent/10 text-accent" : "bg-primary/10 text-primary"
                            )}
                          >
                            {isPositive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                            {Math.abs(diffVal)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  </div>
                )}
              </div>
            </section>

            {diff.cost_change_usd !== null && (
              <section className="ink-invert relative overflow-hidden rounded-2xl p-6 shadow-card">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" />
                  <h2 className="text-[11px] font-medium uppercase tracking-[0.14em]">Monthly cost delta</h2>
                </div>
                <div className="mt-6 flex items-baseline gap-2">
                  <span
                    className={cn(
                      "stat-value text-6xl",
                      diff.cost_change_usd > 0
                        ? "text-primary"
                        : diff.cost_change_usd < 0
                          ? "text-accent"
                          : "text-background"
                    )}
                  >
                    {diff.cost_change_usd > 0 ? "+" : ""}${diff.cost_change_usd.toLocaleString()}
                  </span>
                  <span className="font-mono text-2xs uppercase tracking-[0.16em] opacity-60">/mo</span>
                </div>
              </section>
            )}

            <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <h2 className="font-display text-2xl leading-none text-foreground">Reading the diff</h2>
              </div>
              <ul className="divide-y divide-border/70">
                {[
                  "Green marks additions and mitigations.",
                  "Vermillion marks removals and new exposure.",
                  "Score movement is shown before and after.",
                ].map((line) => (
                  <li key={line} className="py-3 text-xs leading-relaxed text-secondary">
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
