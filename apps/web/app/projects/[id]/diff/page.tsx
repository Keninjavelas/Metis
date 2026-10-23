"use client";

import { useState, useEffect } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { getWorkflowDiff, listProjectVersions } from "@/lib/api/workflows";
import { 
  GitMerge, 
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  Activity,
  Box,
  PlusCircle,
  MinusCircle,
  ArrowUpRight,
  ArrowDownRight
} from "lucide-react";
import { Button } from "@/components/ui";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import Link from "next/link";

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

  // Automatically select the last two versions if not provided
  useEffect(() => {
    if (versions && versions.length >= 2 && (!fromId || !toId)) {
      const vTo = versions[versions.length - 1];
      const vFrom = versions[versions.length - 2];
      router.replace(`/projects/${projectId}/diff?from=${vFrom.id}&to=${vTo.id}`);
    }
  }, [versions, fromId, toId, projectId, router]);

  const { data: diffData, isLoading: diffLoading, isError: diffError } = useQuery({
    queryKey: ["workflow-diff", fromId, toId],
    queryFn: () => getWorkflowDiff(fromId!, toId!),
    enabled: !!fromId && !!toId,
  });

  if (versionsLoading || diffLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="h-8 w-8 rounded-full border-4 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!versions || versions.length < 2) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
        <GitMerge className="h-12 w-12 text-secondary/20" />
        <h2 className="text-xl font-bold text-foreground">Not Enough Versions</h2>
        <p className="text-secondary font-medium">You need at least two workflow runs to perform a diff.</p>
        <Link href={`/projects/${projectId}`}>
          <Button variant="outline" className="rounded-xl mt-4">Back to Project</Button>
        </Link>
      </div>
    );
  }

  if (diffError) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
        <GitMerge className="h-12 w-12 text-secondary/20" />
        <h2 className="text-xl font-bold text-foreground">Diff Unavailable</h2>
        <p className="text-secondary font-medium text-center">
          The selected runs could not be compared. They may belong to different projects.
        </p>
        <Link href={`/projects/${projectId}`}>
          <Button variant="outline" className="rounded-xl mt-4">Back to Project</Button>
        </Link>
      </div>
    );
  }

  if (!diffData) return null;

  const { diff, from_version, to_version } = diffData;

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar">
      <div className="max-w-6xl mx-auto py-12 px-8 space-y-12">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border/40 pb-8">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                <GitMerge className="h-5 w-5" />
              </div>
              <h1 className="text-3xl font-black tracking-tight text-foreground uppercase italic">Architecture Diff</h1>
            </div>
            <p className="text-secondary font-medium flex items-center gap-2">
              Comparing Version {from_version} <ArrowRight className="h-4 w-4" /> Version {to_version}
            </p>
          </div>
          <Link href={`/projects/${projectId}`}>
            <Button variant="outline" className="rounded-xl">Exit Diff</Button>
          </Link>
        </header>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Topology Changes */}
          <div className="space-y-8 lg:col-span-7">
            <section className="space-y-6">
              <h2 className="text-sm font-black uppercase tracking-[0.2em] text-secondary/40 flex items-center gap-2">
                <Box className="h-4 w-4" /> Topology Changes
              </h2>
              <div className="space-y-3">
                {diff.added_services?.length === 0 && diff.removed_services?.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-white dark:bg-white/[0.02] border border-border/40 text-center text-secondary/60 text-sm font-bold">
                    No structural changes between versions.
                  </div>
                ) : (
                  <>
                    {diff.added_services?.map((svc: string) => (
                      <div key={svc} className="flex items-center gap-4 p-4 rounded-2xl bg-green-500/5 border border-green-500/20 text-green-600 dark:text-green-400">
                        <PlusCircle className="h-5 w-5" />
                        <span className="font-bold text-sm">{svc}</span>
                      </div>
                    ))}
                    {diff.removed_services?.map((svc: string) => (
                      <div key={svc} className="flex items-center gap-4 p-4 rounded-2xl bg-red-500/5 border border-red-500/20 text-red-600 dark:text-red-400">
                        <MinusCircle className="h-5 w-5" />
                        <span className="font-bold text-sm">{svc}</span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </section>

            <section className="space-y-6">
              <h2 className="text-sm font-black uppercase tracking-[0.2em] text-secondary/40 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4" /> Threat Landscape
              </h2>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-6 rounded-3xl bg-red-500/5 border border-red-500/20 space-y-2">
                  <p className="text-3xl font-black text-red-600 dark:text-red-400">+{diff.threats_added}</p>
                  <p className="text-[10px] font-black uppercase tracking-widest text-red-600/60">New Threats Introduced</p>
                </div>
                <div className="p-6 rounded-3xl bg-green-500/5 border border-green-500/20 space-y-2">
                  <p className="text-3xl font-black text-green-600 dark:text-green-400">-{diff.threats_removed}</p>
                  <p className="text-[10px] font-black uppercase tracking-widest text-green-600/60">Threats Mitigated</p>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Score Impacts */}
          <div className="space-y-8 lg:col-span-5">
            <section className="p-8 rounded-[2.5rem] bg-white dark:bg-white/[0.02] border border-border/40 space-y-6">
               <h2 className="text-sm font-black uppercase tracking-[0.2em] text-secondary/40 flex items-center gap-2 mb-6">
                <Activity className="h-4 w-4" /> Score Impact
              </h2>
              
              <div className="space-y-4">
                {Object.keys(diff.score_changes || {}).length === 0 ? (
                  <p className="text-sm text-secondary/60 font-medium text-center py-4">No score changes.</p>
                ) : (
                  Object.entries(diff.score_changes).map(([metric, change]: any) => {
                    const diffVal = change.to - change.from;
                    const isPositive = diffVal > 0;
                    return (
                      <div key={metric} className="flex items-center justify-between p-4 rounded-2xl bg-secondary/5 border border-border/40">
                        <span className="capitalize font-bold text-sm text-foreground">
                          {metric.replace(/_/g, ' ')}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="text-secondary line-through text-xs font-bold">{change.from}</span>
                          <ArrowRight className="h-3 w-3 text-secondary/40" />
                          <span className="text-foreground font-black">{change.to}</span>
                          <span className={cn(
                            "text-xs font-black px-2 py-1 rounded-md flex items-center gap-1",
                            isPositive ? "bg-green-500/10 text-green-500" : "bg-red-500/10 text-red-500"
                          )}>
                            {isPositive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                            {Math.abs(diffVal)}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {diff.cost_change_usd !== null && (
              <section className="p-8 rounded-[2.5rem] bg-primary/[0.03] border border-primary/20 space-y-2">
                 <h2 className="text-sm font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" /> Monthly Cost Delta
                </h2>
                <div className="flex items-baseline gap-2 pt-2">
                  <span className={cn(
                    "text-4xl font-black tabular-nums",
                    diff.cost_change_usd > 0 ? "text-red-500" : diff.cost_change_usd < 0 ? "text-green-500" : "text-foreground"
                  )}>
                    {diff.cost_change_usd > 0 ? "+" : ""}${diff.cost_change_usd.toLocaleString()}
                  </span>
                  <span className="text-secondary font-bold text-sm">/mo</span>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
