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

function tone(value?: number | null) {
  if (value == null) return "bg-border";
  if (value >= 80) return "bg-accent";
  if (value >= 60) return "bg-amber-500";
  return "bg-primary";
}

function Score({ label, value }: { label: string; value?: number | null }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[10px] font-medium text-secondary">{label}</span>
        <span className="font-mono text-[13px] font-medium tabular-nums text-foreground">
          {value ?? "—"}
        </span>
      </div>
      <span className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-border/70" aria-hidden>
        <span
          className={`block h-full rounded-full ${tone(value)} transition-all duration-700`}
          style={{ width: `${value ?? 0}%` }}
        />
      </span>
    </div>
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
  const initial = project.name.trim().charAt(0).toUpperCase();

  return (
    <Link
      href={`/projects/${project.id}${latestRun ? `?run=${latestRun.id}` : ""}`}
      className="group flex h-full flex-col rounded-2xl border border-border bg-surface p-5 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:border-foreground/15 hover:shadow-card-hover"
    >
      <div className="flex items-start justify-between gap-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-gradient-to-br from-surface-elevated to-primary/[0.08] font-display text-lg text-foreground">
          {initial}
        </span>
        <div className="flex items-center gap-2">
          {project.is_demo && (
            <span className="rounded-full bg-primary/[0.08] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.06em] text-primary">
              Demo
            </span>
          )}
          <span className="font-mono text-[10px] text-secondary/60">
            {index != null ? String(index).padStart(2, "0") : "—"}
          </span>
        </div>
      </div>

      <h3 className="mt-4 font-display text-[22px] leading-[1.08] tracking-[-0.02em] text-foreground transition-colors group-hover:text-primary">
        {project.name}
      </h3>
      <p className="mt-2 line-clamp-2 text-[12.5px] leading-relaxed text-secondary">
        {project.description || project.source_text || "No description provided."}
      </p>

      {project.frameworks.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {project.frameworks.slice(0, 3).map((framework) => (
            <span
              key={framework}
              className="rounded-full border border-border bg-surface-elevated px-2 py-0.5 text-[9.5px] font-medium text-secondary"
            >
              {framework}
            </span>
          ))}
          {project.frameworks.length > 3 && (
            <span className="px-1 text-[9.5px] font-medium text-secondary/50">
              +{project.frameworks.length - 3}
            </span>
          )}
        </div>
      )}

      <div className="mt-auto grid grid-cols-2 gap-4 border-t border-border pt-4">
        <Score label="Health" value={health} />
        <Score label="Security" value={security} />
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-[10.5px] text-secondary/70">
          <Clock className="h-3 w-3" />
          {relativeTime(updatedAt)}
        </span>
        <span className="flex items-center gap-1 text-[10.5px] font-semibold text-secondary transition-colors group-hover:text-primary">
          Open
          <ArrowUpRight className="h-3 w-3 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}
