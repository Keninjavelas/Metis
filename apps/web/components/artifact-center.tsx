"use client";

import { useEffect, useState } from "react";
import {
  FileText,
  Download,
  ExternalLink,
  Clock,
  Hash,
  FileArchive,
  Eye,
  Info,
  Loader2,
} from "lucide-react";
import { format } from "date-fns";
import { Artifact, WorkflowRun } from "@/lib/api/workflows";
import { authenticatedFetch } from "@/lib/api/client";
import { downloadArtifact, fetchArtifactBlob, openArtifact } from "@/lib/api/artifacts";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { DeployPanel } from "./DeployPanel";
import { ArchitectureCanvasLoader } from "./ArchitectureCanvasLoader";
import { EmbedBadgeModal } from "./EmbedBadgeModal";

interface ArtifactCenterProps {
  run: WorkflowRun;
  presentationMode?: boolean;
}

export function ArtifactCenter({ run, presentationMode = false }: ArtifactCenterProps) {
  const [selectedArtifact, setSelectedArtifact] = useState<Artifact | null>(
    run.artifacts?.find((a) => a.file_name === "architecture.json") || run.artifacts?.[0] || null
  );
  const [isBadgeModalOpen, setIsBadgeModalOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [downloadingBundle, setDownloadingBundle] = useState(false);

  const handleDownloadFullBundle = async () => {
    setActionError(null);
    setDownloadingBundle(true);
    try {
      const response = await authenticatedFetch(`/projects/${run.project_id}/export-bundle`);
      if (!response.ok) throw new Error(`Export failed (${response.status})`);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${run.project_id}.metis.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (error: any) {
      setActionError(error?.message || "Bundle export failed.");
    } finally {
      setDownloadingBundle(false);
    }
  };

  const handleDownload = async () => {
    if (!selectedArtifact) return;
    setActionError(null);
    try {
      await downloadArtifact(selectedArtifact.id, selectedArtifact.file_name);
    } catch (error: any) {
      setActionError(error.message || "Download failed.");
    }
  };

  const handleOpen = async () => {
    if (!selectedArtifact) return;
    setActionError(null);
    try {
      await openArtifact(selectedArtifact.id);
    } catch (error: any) {
      setActionError(error.message || "Could not open artifact.");
    }
  };

  if (!run.artifacts || run.artifacts.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className={cn(
          "flex flex-col items-center justify-center space-y-5 rounded-2xl border border-dashed border-border bg-surface/60 py-24 text-center"
        )}
      >
        <div className="rounded-2xl border border-border bg-background p-6 shadow-card">
          <FileArchive className="h-10 w-10 text-secondary/60" />
        </div>
        <div className="space-y-1.5">
          <h3 className="font-display text-2xl text-foreground">No artifacts generated</h3>
          <p className="max-w-md mx-auto text-sm text-secondary">
            Technical specifications, architecture diagrams, and delivery plans will appear here once the workflow is complete.
          </p>
        </div>
      </motion.div>
    );
  }

  if (presentationMode) {
    return (
      <div className="relative h-[calc(100vh-180px)] min-h-[620px] overflow-hidden rounded-2xl border border-border bg-background shadow-card">
        <div className="absolute left-4 top-4 z-20">
          <Button variant="secondary" size="sm" className="h-9 gap-2 px-3" onClick={() => setIsBadgeModalOpen(true)}>
            <Hash className="h-4 w-4" /> Embed badge
          </Button>
        </div>
        <div className="h-full bg-background p-4">
          {selectedArtifact?.file_name === "architecture.json" ? (
            <ArchitectureCanvasLoader artifactId={selectedArtifact.id} projectId={run.project_id} />
          ) : (
            <div className="flex h-full items-center justify-center">
              <Button
                variant="outline"
                className="h-12 px-6 border-border text-foreground hover:bg-surface-elevated"
                onClick={handleOpen}
              >
                <ExternalLink className="mr-2 h-4 w-4" />
                Open artifact
              </Button>
            </div>
          )}
        </div>
        <EmbedBadgeModal
          isOpen={isBadgeModalOpen}
          onClose={() => setIsBadgeModalOpen(false)}
          projectId={run.project_id}
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-6">
      {/* Left: artifact list */}
      <div className="xl:col-span-3">
        <div className="mb-3 flex items-center justify-between gap-2 px-1">
          <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-secondary">Solution assets</h3>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleDownloadFullBundle}
            disabled={downloadingBundle}
            className="h-7 gap-1.5 px-2.5 text-[11px]"
          >
            {downloadingBundle ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
            Full Bundle (.zip)
          </Button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar xl:flex-col xl:overflow-visible xl:pb-0">
          {run.artifacts.map((artifact) => {
            const isActive = selectedArtifact?.id === artifact.id;
            return (
              <button
                key={artifact.id}
                type="button"
                onClick={() => setSelectedArtifact(artifact)}
                className={cn(
                  "flex min-w-[220px] items-center gap-3 rounded-xl border p-3 text-left transition-all duration-200 xl:min-w-0 xl:w-full",
                  isActive
                    ? "border-primary/50 bg-primary/[0.05] text-foreground shadow-xs"
                    : "border-border bg-surface text-foreground hover:border-foreground/25 hover:shadow-xs"
                )}
              >
                <div
                  className={cn(
                    "shrink-0 rounded-lg p-2",
                    isActive ? "bg-primary/10 text-primary" : "bg-background text-secondary"
                  )}
                >
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{artifact.file_name}</p>
                  <p className="truncate text-[11px] uppercase tracking-[0.04em] text-secondary">{artifact.artifact_type.replaceAll("_", " ")}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Center: preview */}
      <div className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card xl:col-span-6 xl:h-[calc(100vh-300px)] xl:min-h-[560px]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Eye className="h-4 w-4 shrink-0 text-primary" />
            <span className="truncate text-sm font-medium text-foreground">
              {selectedArtifact?.file_name}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" className="h-9 gap-1.5 px-3" onClick={() => setIsBadgeModalOpen(true)}>
              <Hash className="h-3.5 w-3.5" /> Badge
            </Button>
            <Button variant="secondary" size="sm" className="h-9 gap-1.5 px-3" onClick={handleOpen}>
              <ExternalLink className="h-3.5 w-3.5" /> View full
            </Button>
            <Button variant="primary" size="sm" className="h-9 gap-1.5 px-4" onClick={handleDownload}>
              <Download className="h-3.5 w-3.5" /> Download
            </Button>
          </div>
        </div>

        {actionError && (
          <div className="border-b border-primary/20 bg-primary/[0.05] px-4 py-2 text-xs font-medium text-primary">
            {actionError}
          </div>
        )}

        <div className="relative flex-1 overflow-hidden bg-background">
          {!selectedArtifact ? (
            <div className="flex h-full items-center justify-center text-sm text-secondary">Select an artifact</div>
          ) : selectedArtifact.file_name === "architecture.json" ? (
            <div className="h-full p-2">
              <ArchitectureCanvasLoader artifactId={selectedArtifact.id} projectId={run.project_id} />
            </div>
          ) : (
            <ArtifactPreview artifact={selectedArtifact} onOpen={handleOpen} />
          )}
        </div>
      </div>

      {/* Right: real metadata */}
      <div className="xl:col-span-3 flex flex-col gap-4">
        <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="mb-4 flex items-center gap-2">
            <span className="rounded-lg bg-primary/10 p-1.5 text-primary">
              <Info className="h-3.5 w-3.5" />
            </span>
            <h4 className="text-sm font-semibold text-foreground">Asset information</h4>
          </div>
          <div className="space-y-3">
            <MetaItem label="Created" value={format(new Date(selectedArtifact?.created_at || Date.now()), "MMM dd, HH:mm")} />
            <MetaItem label="Type" value={selectedArtifact?.content_type || "—"} />
            <MetaItem label="Artifact ID" value={selectedArtifact ? selectedArtifact.id.slice(0, 8) : "—"} />
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
          <div className="mb-4 flex items-center gap-2">
            <span className="rounded-lg bg-primary/10 p-1.5 text-primary">
              <Clock className="h-3.5 w-3.5" />
            </span>
            <h4 className="text-sm font-semibold text-foreground">Run context</h4>
          </div>
          <div className="space-y-3">
            <MetaItem label="Version" value={`v${run.version ?? 1}`} />
            <MetaItem label="Status" value={run.status} />
            <MetaItem label="Agent outputs" value={`${run.agent_outputs?.length ?? 0}`} />
            <MetaItem label="Run ID" value={run.id.slice(0, 8)} />
          </div>
        </section>

        <TerraformVerificationCard run={run} />

        <DeployPanel projectId={run.project_id} />
      </div>

      <EmbedBadgeModal
        isOpen={isBadgeModalOpen}
        onClose={() => setIsBadgeModalOpen(false)}
        projectId={run.project_id}
      />
    </div>
  );
}

function ArtifactPreview({ artifact, onOpen }: { artifact: Artifact; onOpen: () => void }) {
  const [state, setState] = useState<{
    kind: "loading" | "error" | "image" | "json" | "binary";
    url?: string;
    text?: string;
    error?: string;
  }>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | undefined;

    async function load() {
      setState({ kind: "loading" });
      try {
        const blob = await fetchArtifactBlob(artifact.id);
        if (cancelled) return;

        if (artifact.content_type.startsWith("image/")) {
          objectUrl = URL.createObjectURL(blob);
          setState({ kind: "image", url: objectUrl });
          return;
        }

        const isText =
          artifact.content_type.includes("json") ||
          artifact.content_type.includes("yaml") ||
          artifact.content_type.startsWith("text/") ||
          /\.(json|ya?ml|tf|sh|md|mmd|drawio)$/i.test(artifact.file_name);
        if (isText) {
          const raw = await blob.text();
          let pretty = raw;
          if (artifact.content_type.includes("json") || artifact.file_name.endsWith(".json")) {
            try {
              pretty = JSON.stringify(JSON.parse(raw), null, 2);
            } catch {
              // keep raw text if non-JSON
            }
          }
          if (!cancelled) setState({ kind: "json", text: pretty.slice(0, 200_000) });
          return;
        }

        setState({ kind: "binary" });
      } catch (error: any) {
        if (!cancelled) setState({ kind: "error", error: error.message || "Preview failed." });
      }
    }

    load();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [artifact.id, artifact.content_type, artifact.file_name]);

  if (state.kind === "loading") {
    return (
      <div className="flex h-full items-center justify-center gap-3 text-sm text-secondary">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        Loading preview…
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-primary">{state.error}</div>
    );
  }

  if (state.kind === "image" && state.url) {
    return (
      <div className="flex h-full items-center justify-center overflow-auto p-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- Blob URLs cannot be routed through the Next.js image optimizer. */}
        <img src={state.url} alt={artifact.file_name} className="max-h-full max-w-full object-contain" />
      </div>
    );
  }

  if (state.kind === "json" && state.text) {
    return (
      <pre className="h-full overflow-auto p-4 font-mono text-xs leading-relaxed text-foreground/85 custom-scrollbar">
        {state.text}
      </pre>
    );
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 p-6 text-center">
      <div className="rounded-2xl border border-border bg-surface-elevated p-6">
        <FileText className="h-12 w-12 text-primary" />
      </div>
      <div className="space-y-1">
        <h4 className="font-display text-2xl text-foreground">{artifact.file_name}</h4>
        <p className="text-xs uppercase tracking-[0.06em] text-secondary">{artifact.artifact_type.replaceAll("_", " ")} document</p>
      </div>
      <Button
        variant="outline"
        className="border-border text-foreground hover:bg-surface-elevated"
        onClick={onOpen}
      >
        <ExternalLink className="mr-2 h-4 w-4" />
        Open in browser
      </Button>
    </div>
  );
}

function TerraformVerificationCard({ run }: { run: WorkflowRun }) {
  const remediation = run.agent_outputs?.find((o) => o.agent_name === "terraform_remediation")?.json_output;
  if (!remediation || typeof remediation !== "object") return null;

  const trace = Array.isArray(remediation.remediation_trace) ? remediation.remediation_trace : [];
  const allFixes = trace.flatMap((step: any) => (Array.isArray(step?.fixes_applied) ? step.fixes_applied : []));
  const isValid = Boolean(remediation.valid);

  return (
    <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-foreground">Self-Healing Terraform</h4>
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase",
            isValid
              ? "border-accent/30 bg-accent/10 text-accent"
              : "border-primary/30 bg-primary/10 text-primary"
          )}
        >
          {isValid ? "Valid" : "Needs review"}
        </span>
      </div>
      <div className="space-y-2.5">
        <MetaItem label="Mode" value={String(remediation.validation_mode || "full")} />
        <MetaItem label="Passes" value={String(remediation.iterations ?? trace.length ?? 1)} />
        <MetaItem label="Patches" value={String(allFixes.length)} />
      </div>
      {allFixes.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-border pt-3 text-[11.5px] text-secondary">
          {allFixes.slice(0, 5).map((fix: string, index: number) => (
            <li key={`${index}-${fix.slice(0, 20)}`} className="leading-snug">
              • {fix}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-secondary">{label}</span>
      <span className="truncate font-mono text-xs text-foreground">{value}</span>
    </div>
  );
}
