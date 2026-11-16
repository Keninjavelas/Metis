"use client";

import { Sparkles } from "lucide-react";

import type { WorkflowRun } from "@/lib/api/workflows";
import { cn } from "@/lib/utils";

function formatTimestamp(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function OutputEvidence({
  run,
  agent,
  className,
}: {
  run: WorkflowRun;
  agent?: string;
  className?: string;
}) {
  const output = agent
    ? run.agent_outputs?.find((entry) => entry.agent_name === agent)
    : undefined;
  const tokens = output?.token_count
    ? (output.token_count.input || 0) + (output.token_count.output || 0)
    : run.total_tokens
      ? (run.total_tokens.input || 0) + (run.total_tokens.output || 0)
      : null;
  const generatedAt = output?.created_at || run.completed_at;
  const runtime = output?.execution_time_ms?.total;
  const execMode =
    output?.execution_time_ms?.execution_mode || run.execution_time_ms?.execution_mode;
  const fallbackReason = output?.execution_time_ms?.fallback_reason;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-2.5 gap-y-1 px-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-secondary",
        className,
      )}
    >
      <span className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/[0.05] px-2 py-0.5 text-[8px] font-semibold tracking-[0.08em] text-primary">
        <Sparkles className="h-2.5 w-2.5" />
        {execMode === "deterministic_fallback"
          ? "Deterministic Fallback"
          : execMode === "deterministic"
            ? "Deterministic Engine"
            : "Live LLM"}
      </span>
      {execMode === "deterministic_fallback" && (
        <span
          title={fallbackReason || "Live provider failed; fell back to deterministic rules."}
          className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[8px] font-semibold text-amber-400"
        >
          Fallback active
        </span>
      )}
      {run.provider_used && <span>{run.provider_used}</span>}
      {output?.agent_name && <span>{output.agent_name.replace(/_/g, " ")}</span>}
      {generatedAt && <span>{formatTimestamp(generatedAt)}</span>}
      {tokens ? <span>{tokens.toLocaleString()} tokens</span> : null}
      {runtime ? <span>{Math.round(runtime).toLocaleString()} ms</span> : null}
    </div>
  );
}
