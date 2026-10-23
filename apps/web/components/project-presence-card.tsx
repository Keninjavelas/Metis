"use client";

import { ArrowRight, Clock } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui";
import type { ProjectRead } from "@/lib/types";

function relativeTime(value?: string | null): string {
  if (!value) return "No runs yet";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "No runs yet";
  const diffMinutes = Math.round((Date.now() - then) / 60000);
  if (diffMinutes < 1) return "Updated just now";
  if (diffMinutes < 60) return `Updated ${diffMinutes}m ago`;
  const hours = Math.round(diffMinutes / 60);
  if (hours < 24) return `Updated ${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `Updated ${days}d ago`;
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function ProjectPresenceCard({ project }: { project: ProjectRead }) {
  const runs = project.workflow_runs ?? [];
  const latestRun = runs[0];
  const health = latestRun?.health_score;
  const security = latestRun?.security_score;
  const updatedAt = latestRun?.completed_at ?? latestRun?.started_at ?? project.created_at;

  return (
    <Link href={`/projects/${project.id}${latestRun ? `?run=${latestRun.id}` : ""}`} className="block h-full">
      <div className="group flex h-full flex-col rounded-xl border border-border bg-surface p-5 transition-colors hover:border-primary/40">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2">
              <h3 className="truncate text-base font-semibold text-foreground group-hover:text-primary transition-colors">
                {project.name}
              </h3>
              {project.is_demo && <Badge tone="primary">Demo</Badge>}
            </div>
            <p className="line-clamp-2 text-sm leading-relaxed text-secondary">
              {project.description || "No description provided."}
            </p>
          </div>
          <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-secondary/50 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </div>

        {project.frameworks.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {project.frameworks.slice(0, 3).map((framework) => (
              <span
                key={framework}
                className="rounded-md border border-border/60 bg-background px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-secondary"
              >
                {framework}
              </span>
            ))}
            {project.frameworks.length > 3 && (
              <span className="text-[10px] font-medium text-secondary/60">
                +{project.frameworks.length - 3}
              </span>
            )}
          </div>
        )}

        <div className="mt-auto grid grid-cols-2 gap-3 pt-5">
          <div className="rounded-lg border border-border/60 bg-background p-3">
            <p className="text-[10px] font-medium uppercase tracking-wider text-secondary/70">Health</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
              {health != null ? health : "—"}
              {health != null && <span className="ml-0.5 text-[11px] font-normal text-secondary/60">/100</span>}
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-background p-3">
            <p className="text-[10px] font-medium uppercase tracking-wider text-secondary/70">Security</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
              {security != null ? security : "—"}
              {security != null && <span className="ml-0.5 text-[11px] font-normal text-secondary/60">/100</span>}
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between text-[11px] text-secondary/70">
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {relativeTime(updatedAt)}
          </span>
          <span>
            {runs.length} run{runs.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>
    </Link>
  );
}
