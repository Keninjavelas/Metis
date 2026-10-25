"use client";

import { ArrowUpRight, Clock } from "lucide-react";
import Link from "next/link";
import type { ProjectRead } from "@/lib/types";

function relativeTime(value?: string | null): string {
  if (!value) return "No runs yet";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "No runs yet";
  const diffMinutes = Math.round((Date.now() - then) / 60000);
  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const hours = Math.round(diffMinutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function Scorebar({ value }: { value: number | null | undefined }) {
  return (
    <span className="mt-2 block h-px w-full bg-border" aria-hidden>
      <span
        className="block h-px bg-primary transition-all duration-700"
        style={{ width: `${value ?? 0}%` }}
      />
    </span>
  );
}

export function ProjectPresenceCard({
  project,
  index,
}: {
  project: ProjectRead;
  index?: number;
}) {
  const runs = project.workflow_runs ?? [];
  const latestRun = runs[0];
  const health = latestRun?.health_score;
  const security = latestRun?.security_score;
  const updatedAt = latestRun?.completed_at ?? latestRun?.started_at ?? project.created_at;

  return (
    <Link
      href={`/projects/${project.id}${latestRun ? `?run=${latestRun.id}` : ""}`}
      className="group relative flex h-full flex-col border border-border bg-background p-6 transition-all duration-500 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:border-foreground/50 hover:shadow-plate-soft"
    >
      <span
        aria-hidden
        className="absolute right-0 top-0 h-2 w-2 bg-primary opacity-0 transition-opacity duration-500 group-hover:opacity-100"
      />

      <div className="flex items-start justify-between gap-4">
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-secondary/60">
          {index != null ? String(index).padStart(2, "0") : "—"}
          <span className="mx-2 text-border">/</span>
          {runs.length} {runs.length === 1 ? "run" : "runs"}
        </span>
        <div className="flex items-center gap-2">
          {project.is_demo && <span className="tag">Demo</span>}
          <ArrowUpRight className="h-4 w-4 text-secondary/40 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
        </div>
      </div>

      <h3 className="mt-6 font-display text-2xl leading-[1.05] tracking-[-0.02em] text-foreground transition-colors group-hover:text-primary">
        {project.name}
      </h3>
      <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-secondary">
        {project.description || project.source_text || "No description provided."}
      </p>

      {project.frameworks.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-x-3 gap-y-1">
          {project.frameworks.slice(0, 4).map((framework) => (
            <span
              key={framework}
              className="font-mono text-[8px] uppercase tracking-[0.14em] text-secondary/70"
            >
              {framework}
            </span>
          ))}
          {project.frameworks.length > 4 && (
            <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-secondary/40">
              +{project.frameworks.length - 4}
            </span>
          )}
        </div>
      )}

      <div className="mt-auto grid grid-cols-2 border-t border-border pt-5">
        <div className="pr-4">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-secondary/60">
              Health
            </span>
            <span className="stat-value text-2xl text-foreground">{health ?? "—"}</span>
          </div>
          <Scorebar value={health} />
        </div>
        <div className="border-l border-border pl-4">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-secondary/60">
              Security
            </span>
            <span className="stat-value text-2xl text-foreground">{security ?? "—"}</span>
          </div>
          <Scorebar value={security} />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <span className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-secondary/60">
          <Clock className="h-3 w-3" />
          {relativeTime(updatedAt)}
        </span>
        <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-secondary/50 transition-colors group-hover:text-primary">
          Open workspace
        </span>
      </div>
    </Link>
  );
}
