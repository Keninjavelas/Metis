"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Boxes, Code2, Copy, Loader2 } from "lucide-react";

import { ArchitectureCanvas } from "@/components/ArchitectureCanvas";
import { EmbedBadgeModal } from "@/components/EmbedBadgeModal";
import { Button } from "@/components/ui";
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
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  if (isError || !snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md border border-border bg-surface/40 p-8 text-center">
          <span className="eyebrow">404 / Not found</span>
          <h1 className="mt-3 font-display text-3xl text-foreground">Snapshot not found</h1>
          <p className="mt-2 text-sm text-secondary">
            This link may have been removed, or the snapshot never existed.
          </p>
          <Link href="/login" className="mt-6 inline-block">
            <Button>Open Metis</Button>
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
      <header className="flex flex-col gap-4 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-8">
        <div className="flex items-center gap-3">
          <Link href="/login" className="flex items-baseline gap-2">
            <span className="font-display text-xl leading-none tracking-tight">Metis</span>
          </Link>
          <span className="h-3 w-px bg-border" aria-hidden />
          <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-secondary">Public snapshot</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handleCopyLink} className="gap-1.5 text-xs">
            <Copy className="h-3.5 w-3.5" />
            <span>{copied ? "Link copied" : "Share link"}</span>
          </Button>
          {snapshot.project_id && (
            <Button
              variant="outline"
              onClick={() => setIsEmbedBadgeOpen(true)}
              className="gap-1.5 text-xs"
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>Embed badge</span>
            </Button>
          )}
          <Link href="/login">
            <Button className="gap-1.5 text-xs">
              <span>Open Metis</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </header>

      {copyError && (
        <p className="border-b border-amber-500/30 bg-amber-500/[0.07] px-5 py-2 text-xs text-amber-700 dark:text-amber-400 lg:px-8">
          Clipboard access was denied. Copy the address bar URL to share this snapshot.
        </p>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-10 p-5 py-10 lg:p-8 lg:py-14">
        <div className="flex flex-wrap items-end justify-between gap-8 border-b border-border pb-8">
          <div className="max-w-3xl">
            <div className="flex items-center gap-3">
              <span className="font-mono text-2xs tracking-[0.16em] text-primary">01</span>
              <span className="h-px w-8 bg-border" aria-hidden />
              <span className="eyebrow">Architecture record</span>
            </div>
            <h1 className="mt-4 font-display text-4xl leading-[1.05] tracking-tight text-foreground sm:text-5xl">
              {snapshot.title}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-secondary">{snapshot.description}</p>
            {snapshot.created_at && (
              <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.18em] text-secondary/60">
                Shared {new Date(snapshot.created_at).toLocaleDateString()}
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-px border border-border bg-border">
            <div className="min-w-24 bg-background p-4 text-center">
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-secondary">Metis score</span>
              <span className="mt-1 block font-display text-2xl leading-none text-primary">
                {score != null ? score : "—"}
              </span>
            </div>
            <div className="min-w-24 bg-background p-4 text-center">
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-secondary">Est. cost</span>
              <span className="mt-1 block font-display text-2xl leading-none text-accent">
                {cost != null ? `$${Math.round(cost).toLocaleString()}` : "—"}
              </span>
            </div>
            <div className="min-w-24 bg-background p-4 text-center">
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-secondary">Risk score</span>
              <span className="mt-1 block font-display text-2xl leading-none text-amber-600 dark:text-amber-400">
                {risk != null ? risk : "—"}
              </span>
            </div>
          </div>
        </div>

        <div className="h-[560px] overflow-hidden border border-border bg-background p-2">
          <ArchitectureCanvas architectureData={architectureData} readOnly showShareButton={false} />
        </div>

        <section className="border-t border-border pt-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-2xl text-foreground">Cost and risk summary</h2>
            <span className="font-mono text-2xs uppercase tracking-[0.18em] text-secondary/50">02 / Ledger</span>
          </div>
          <div className="mt-5 grid gap-px border border-border bg-border md:grid-cols-2">
            <div className="bg-background p-5">
              <p className="eyebrow">Cost breakdown</p>
              {costEntries.length > 0 ? (
                <dl className="mt-4 space-y-2">
                  {costEntries.map(([key, value]) => (
                    <div key={key} className="flex items-baseline justify-between gap-3 border-b border-border/60 pb-2 text-sm last:border-b-0">
                      <dt className="capitalize text-secondary">{key.replace(/_/g, " ")}</dt>
                      <dd className="font-mono text-xs text-foreground">
                        {typeof value === "number" ? `$${value.toLocaleString()}` : String(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-4 text-sm text-secondary">No cost breakdown was recorded for this snapshot.</p>
              )}
            </div>
            <div className="bg-background p-5">
              <p className="eyebrow">Snapshot notes</p>
              <p className="mt-4 text-sm leading-relaxed text-secondary">
                This public view is read-only. It excludes user secrets, tokens, and internal account details.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-5 text-center">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-secondary">
          Generated by Metis ·{" "}
          <Link href="/login" className="text-primary hover:underline">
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
