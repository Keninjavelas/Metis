"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Boxes, Code2, Copy, Loader2, ShieldCheck } from "lucide-react";

import { ArchitectureCanvas } from "@/components/ArchitectureCanvas";
import { EmbedBadgeModal } from "@/components/EmbedBadgeModal";
import { Badge, Button } from "@/components/ui";
import { fetchClient } from "@/lib/api/client";

interface SnapshotNode {
  id: string;
  label: string;
  type: string;
  cost?: number;
  risk?: string;
  description?: string;
  isSecurity?: boolean;
  isDatabase?: boolean;
  isFrontend?: boolean;
  isApi?: boolean;
}

interface Snapshot {
  project_id: string;
  slug: string;
  title: string;
  description: string;
  architecture_json: {
    nodes: SnapshotNode[];
    edges: Array<{ source: string; target: string; label?: string }>;
  } | null;
  cost_breakdown: Record<string, unknown> | null;
  cost_monthly: number | null;
  metis_score: number | null;
  risk_score: number | null;
  created_at: string | null;
}

export default function PublicSnapshotPage() {
  const params = useParams();
  const slug = params?.uuid as string;
  const [isEmbedBadgeOpen, setIsEmbedBadgeOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  const { data: snapshot, isLoading, isError } = useQuery<Snapshot>({
    queryKey: ["snapshot", slug],
    queryFn: () => fetchClient(`/api/snapshots/${slug}`),
    retry: false,
  });

  const handleCopyLink = async () => {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(true);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-secondary">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (isError || !snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 text-center">
          <h1 className="text-lg font-semibold text-foreground">Snapshot not found</h1>
          <p className="mt-1 text-sm text-secondary">
            This link may have been removed, or the snapshot never existed.
          </p>
          <Link href="/login" className="mt-4 inline-block">
            <Button className="rounded-lg">Open Metis</Button>
          </Link>
        </div>
      </div>
    );
  }

  const score = snapshot.metis_score;
  const cost = snapshot.cost_monthly;
  const risk = snapshot.risk_score;
  const architectureData = snapshot.architecture_json || { nodes: [], edges: [] };
  const costEntries = Object.entries(snapshot.cost_breakdown ?? {}).filter(
    ([, value]) => typeof value === "string" || typeof value === "number"
  );

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex flex-col gap-4 border-b border-border bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-8">
        <div className="flex items-center gap-3">
          <Link href="/login" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white">
              <Boxes className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight">Metis</span>
          </Link>
          <span className="text-secondary/40">/</span>
          <Badge tone="primary">Public snapshot</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handleCopyLink} className="gap-1.5 rounded-lg text-xs">
            <Copy className="h-3.5 w-3.5" />
            <span>{copied ? "Link copied" : "Share link"}</span>
          </Button>
          {snapshot.project_id && (
            <Button
              variant="outline"
              onClick={() => setIsEmbedBadgeOpen(true)}
              className="gap-1.5 rounded-lg text-xs"
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>Embed badge</span>
            </Button>
          )}
          <Link href="/login">
            <Button className="gap-1.5 rounded-lg text-xs">
              <span>Open Metis</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </header>

      {copyError && (
        <p className="border-b border-amber-500/30 bg-amber-500/10 px-5 py-2 text-xs text-amber-700 dark:text-amber-400 lg:px-8">
          Clipboard access was denied. Copy the address bar URL to share this snapshot.
        </p>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-5 lg:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{snapshot.title}</h1>
            <p className="mt-1 max-w-3xl text-sm text-secondary">{snapshot.description}</p>
            {snapshot.created_at && (
              <p className="mt-2 text-xs text-secondary">
                Shared {new Date(snapshot.created_at).toLocaleDateString()}
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="min-w-24 rounded-xl border border-border bg-surface p-3 text-center">
              <span className="block text-[11px] text-secondary">Metis score</span>
              <span className="text-lg font-semibold text-primary">
                {score != null ? `${score}/100` : "—"}
              </span>
            </div>
            <div className="min-w-24 rounded-xl border border-border bg-surface p-3 text-center">
              <span className="block text-[11px] text-secondary">Est. cost</span>
              <span className="text-lg font-semibold text-green-600 dark:text-green-400">
                {cost != null ? `$${Math.round(cost).toLocaleString()}/mo` : "—"}
              </span>
            </div>
            <div className="min-w-24 rounded-xl border border-border bg-surface p-3 text-center">
              <span className="block text-[11px] text-secondary">Risk score</span>
              <span className="text-lg font-semibold text-amber-600 dark:text-amber-400">
                {risk != null ? `${risk}/100` : "—"}
              </span>
            </div>
          </div>
        </div>

        <div className="h-[560px] overflow-hidden rounded-xl border border-border bg-surface p-3">
          <ArchitectureCanvas architectureData={architectureData} readOnly showShareButton={false} />
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Cost and risk summary
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-border bg-background p-4">
              <p className="text-[11px] font-medium uppercase tracking-wide text-secondary">Cost breakdown</p>
              {costEntries.length > 0 ? (
                <dl className="mt-3 space-y-2">
                  {costEntries.map(([key, value]) => (
                    <div key={key} className="flex items-baseline justify-between gap-3 text-sm">
                      <dt className="text-secondary">{key.replace(/_/g, " ")}</dt>
                      <dd className="font-medium text-foreground">
                        {typeof value === "number" ? `$${value.toLocaleString()}` : String(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-3 text-sm text-secondary">No cost breakdown was recorded for this snapshot.</p>
              )}
            </div>
            <div className="rounded-lg border border-border bg-background p-4">
              <p className="text-[11px] font-medium uppercase tracking-wide text-secondary">Snapshot notes</p>
              <p className="mt-3 text-sm leading-relaxed text-secondary">
                This public view is read-only. It excludes user secrets, tokens, and internal account details.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-border bg-surface py-5 text-center text-xs text-secondary">
        <p>
          Generated by Metis.{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Create your own workspace
          </Link>
        </p>
      </footer>

      <EmbedBadgeModal
        isOpen={isEmbedBadgeOpen}
        onClose={() => setIsEmbedBadgeOpen(false)}
        projectId={snapshot.project_id}
      />
    </div>
  );
}
