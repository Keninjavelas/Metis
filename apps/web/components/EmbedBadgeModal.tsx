"use client";

import { useState } from "react";
import { CheckCircle2, Copy, X } from "lucide-react";

import { Button, Badge } from "@/components/ui";
import { API_BASE_URL } from "@/lib/api/client";

export interface EmbedBadgeModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId?: string;
}

export function EmbedBadgeModal({ isOpen, onClose, projectId }: EmbedBadgeModalProps) {
  const [metric, setMetric] = useState<"score" | "cost">("score");
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const appBaseUrl =
    typeof window !== "undefined" ? window.location.origin : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const effectiveProjectId = projectId || "your-project-id";
  const badgePath = `${API_BASE_URL}/api/badges/${effectiveProjectId}/${metric}.svg`;
  const projectUrl = `${appBaseUrl}/projects/${effectiveProjectId}`;
  const markdownSnippet = `[![Metis ${metric === "score" ? "Score" : "Cost"}](${badgePath})](${projectUrl})`;

  const copyToClipboard = async () => {
    await navigator.clipboard.writeText(markdownSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const canPreview = !!projectId;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-xl space-y-6 rounded-2xl border border-border bg-surface p-6 shadow-float">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-secondary transition-colors hover:bg-background hover:text-foreground"
          aria-label="Close embed badge dialog"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="space-y-2">
          <Badge tone="primary">Embed badge</Badge>
          <h3 className="font-display text-2xl leading-tight text-foreground">Share live Metis metrics</h3>
          <p className="text-sm text-secondary">
            Copy Markdown for a project badge that stays linked to the latest cost or score.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setMetric("score")}
            className={`tag transition-colors ${
              metric === "score" ? "border-primary text-primary" : "hover:text-foreground"
            }`}
          >
            Metis Score
          </button>
          <button
            onClick={() => setMetric("cost")}
            className={`tag transition-colors ${
              metric === "cost" ? "border-primary text-primary" : "hover:text-foreground"
            }`}
          >
            Monthly Cost
          </button>
        </div>

        <div className="rounded-xl border border-border bg-[#0b0a09] p-5 text-center">
          {canPreview ? (
            /* eslint-disable-next-line @next/next/no-img-element -- The badge is a runtime-generated SVG served by the API. */
            <img src={badgePath} alt="Metis badge preview" className="mx-auto h-8" />
          ) : (
            <p className="text-xs text-secondary">Preview appears when a project is selected.</p>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-secondary">Markdown snippet</span>
            <button
              onClick={copyToClipboard}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/[0.06]"
            >
              {copied ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <div className="rounded-xl border border-border bg-background p-3 font-mono text-xs leading-relaxed text-secondary break-all">
            {markdownSnippet}
          </div>
        </div>

        <div className="flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
