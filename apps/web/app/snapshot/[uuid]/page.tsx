"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Code2, Copy, ShieldCheck } from "lucide-react";

import { ArchitectureCanvas } from "@/components/ArchitectureCanvas";
import { EmbedBadgeModal } from "@/components/EmbedBadgeModal";
import { Badge, Button } from "@/components/ui";
import { fetchClient } from "@/lib/api/client";

export default function PublicSnapshotPage() {
  const params = useParams();
  const slug = params?.uuid as string;
  const [isEmbedBadgeOpen, setIsEmbedBadgeOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data: snapshot } = useQuery({
    queryKey: ["snapshot", slug],
    queryFn: () => fetchClient(`/api/snapshots/${slug}`),
  });

  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const title = snapshot?.title || "Architecture Snapshot";
  const description = snapshot?.description || "Read-only shared architecture from Metis.";
  const cost = snapshot?.cost_monthly ?? 0;
  const score = snapshot?.metis_score ?? 0;
  const risk = snapshot?.risk_score ?? 0;
  const architectureData = snapshot?.architecture_json || { nodes: [], edges: [] };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex flex-col gap-4 border-b border-border/60 bg-card px-6 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link href="/login" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-sm font-black text-white">M</div>
            <span className="text-lg font-black uppercase italic tracking-tight">METIS</span>
          </Link>
          <span className="text-sm text-secondary/40">/</span>
          <Badge tone="primary" className="text-xs normal-case">
            PUBLIC SNAPSHOT
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleCopyLink} className="gap-1.5 rounded-xl text-xs font-bold">
            <Copy className="h-3.5 w-3.5" />
            <span>{copied ? "Link Copied!" : "Share Link"}</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => setIsEmbedBadgeOpen(true)}
            className="gap-1.5 rounded-xl border-primary/30 text-xs font-bold text-primary hover:bg-primary/10"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Embed Badge</span>
          </Button>
          <Link href="/login">
            <Button className="gap-1.5 rounded-xl text-xs font-bold shadow-md">
              <span>Remix in Metis</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 p-6 sm:p-12">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-black uppercase italic tracking-tight sm:text-4xl">{title}</h1>
            <p className="max-w-3xl text-sm font-medium leading-relaxed text-secondary">{description}</p>
          </div>

          <div className="flex items-center gap-3">
            <div className="min-w-[100px] rounded-2xl border border-border/60 bg-card p-3.5 text-center shadow-sm">
              <span className="block text-[10px] font-black uppercase text-secondary/60">Metis Score</span>
              <span className="text-2xl font-black text-primary">{score}/100</span>
            </div>
            <div className="min-w-[100px] rounded-2xl border border-border/60 bg-card p-3.5 text-center shadow-sm">
              <span className="block text-[10px] font-black uppercase text-secondary/60">Est. Cost</span>
              <span className="text-2xl font-black text-green-500">
                ${cost.toFixed(0)}
                <span className="text-xs font-normal text-secondary">/mo</span>
              </span>
            </div>
            <div className="min-w-[100px] rounded-2xl border border-border/60 bg-card p-3.5 text-center shadow-sm">
              <span className="block text-[10px] font-black uppercase text-secondary/60">Risk Score</span>
              <span className="text-2xl font-black text-amber-500">{risk}/100</span>
            </div>
          </div>
        </div>

        <div className="h-[620px] overflow-hidden rounded-3xl border border-primary/20 bg-primary/[0.02] p-4 shadow-sm">
          <ArchitectureCanvas architectureData={architectureData} readOnly showShareButton={false} />
        </div>

        <div className="rounded-3xl border border-border/60 bg-card p-8 shadow-sm">
          <h3 className="flex items-center gap-2 text-lg font-bold text-foreground">
            <ShieldCheck className="h-5 w-5 text-green-500" /> Cost and Risk Summary
          </h3>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-border/40 bg-secondary/5 p-4">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary/50">Cost Breakdown</p>
              <pre className="mt-3 whitespace-pre-wrap break-words text-xs text-secondary">
                {JSON.stringify(snapshot?.cost_breakdown || {}, null, 2)}
              </pre>
            </div>
            <div className="rounded-2xl border border-border/40 bg-secondary/5 p-4">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary/50">Snapshot Notes</p>
              <p className="mt-3 text-sm text-secondary">
                This public view is read-only and excludes user secrets, tokens, and internal account details.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-border/40 bg-card py-6 text-center text-xs text-secondary">
        <p>
          Generated by <strong className="text-foreground">Metis AI Engineering OS</strong>. Want your own architecture workspace?{" "}
          <Link href="/login" className="font-bold text-primary hover:underline">
            Try Metis
          </Link>
        </p>
      </footer>

      <EmbedBadgeModal isOpen={isEmbedBadgeOpen} onClose={() => setIsEmbedBadgeOpen(false)} projectId={snapshot?.project_id} />
    </div>
  );
}
