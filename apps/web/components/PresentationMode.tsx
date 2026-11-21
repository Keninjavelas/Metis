"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, DollarSign, Loader2, Pause, Play, X, Zap } from "lucide-react";

import { ArchitectureCanvas, type CanvasEdge, type CanvasNode } from "@/components/ArchitectureCanvas";
import { ArchitectureCanvasLoader } from "@/components/ArchitectureCanvasLoader";
import { getOutput } from "@/components/workspace-primitives";
import { extractFirmSignOffs } from "@/components/workspace-tab-views";
import { listProjects, type Project } from "@/lib/api/projects";
import { getWorkflowRun, type WorkflowRun } from "@/lib/api/workflows";
import type { ProjectRead, WorkflowRunRead } from "@/lib/types";

export interface PresentationModeProps {
  isOpen: boolean;
  onClose: () => void;
  project?: Project | ProjectRead | null;
  run?: WorkflowRun | WorkflowRunRead | null;
}

function deriveCanvasFromOutput(arch: any): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  if (!arch || typeof arch !== "object") {
    return { nodes: [], edges: [] };
  }
  const apis = Array.isArray(arch.apis) ? arch.apis : [];
  const services = Array.isArray(arch.services) ? arch.services : [];
  const datastores = Array.isArray(arch.datastores) ? arch.datastores : [];

  const nodes: CanvasNode[] = [
    ...apis.map((api: any, index: number) => ({
      id: `api-${index}`,
      label: typeof api === "string" ? api : api.name || `API ${index + 1}`,
      type: "API",
      kind: "api" as const,
      description: typeof api === "string" ? "" : api.description || "",
      isApi: true,
    })),
    ...services.map((svc: any, index: number) => ({
      id: `svc-${index}`,
      label: typeof svc === "string" ? svc : svc.name || `Service ${index + 1}`,
      type: "Service",
      kind: "service" as const,
      description: typeof svc === "string" ? "" : svc.responsibility || "",
    })),
    ...datastores.map((db: any, index: number) => ({
      id: `db-${index}`,
      label: typeof db === "string" ? db : db.name || `Datastore ${index + 1}`,
      type: "Datastore",
      kind: "data" as const,
      description: typeof db === "string" ? "" : db.purpose || "",
      isDatabase: true,
    })),
  ];

  const edges: CanvasEdge[] = [];
  if (apis.length > 0 && services.length > 0) {
    edges.push({ id: "e-api-svc", source: "api-0", target: "svc-0", label: "routes" });
  }
  if (services.length > 0 && datastores.length > 0) {
    edges.push({ id: "e-svc-db", source: "svc-0", target: "db-0", label: "persists" });
  }
  return { nodes, edges };
}

export function PresentationMode({
  isOpen,
  onClose,
  project: propProject = null,
  run: propRun = null,
}: PresentationModeProps) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [activeStep, setActiveStep] = useState(0);
  const [loadedProject, setLoadedProject] = useState<Project | ProjectRead | null>(propProject);
  const [loadedRun, setLoadedRun] = useState<WorkflowRun | WorkflowRunRead | null>(propRun);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setLoadedProject(propProject);
  }, [propProject]);

  useEffect(() => {
    setLoadedRun(propRun);
  }, [propRun]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    async function resolveLatestData() {
      if (propRun && propProject) return;
      setIsLoading(true);
      try {
        let targetProject = propProject;
        if (!targetProject) {
          const allProjects = await listProjects();
          targetProject =
            allProjects.find((p) => (p.workflow_runs || []).some((r: any) => r.status === "completed")) ||
            allProjects[0] ||
            null;
          if (!cancelled) setLoadedProject(targetProject);
        }

        const targetRunId = propRun?.id || targetProject?.workflow_runs?.[0]?.id;
        if (targetRunId && !propRun) {
          const fullRun = await getWorkflowRun(targetRunId);
          if (!cancelled) setLoadedRun(fullRun);
        }
      } catch {
        // Keep available state if API fetch fails
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void resolveLatestData();
    return () => {
      cancelled = true;
    };
  }, [isOpen, propProject, propRun]);

  const activeRun = (loadedRun || propRun) as WorkflowRun | undefined;
  const activeProject = loadedProject || propProject;

  const architectureOutput = useMemo(() => getOutput(activeRun, "architecture"), [activeRun]);
  const boardroomOutput = useMemo(() => getOutput(activeRun, "boardroom_debate"), [activeRun]);
  const costOutput = useMemo(() => getOutput(activeRun, "cost_modeling"), [activeRun]);
  const remediationOutput = useMemo(() => getOutput(activeRun, "terraform_remediation"), [activeRun]);
  const firmSignOffs = useMemo(() => extractFirmSignOffs(activeRun), [activeRun]);

  const archArtifact = activeRun?.artifacts?.find((a) => a.file_name === "architecture.json");
  const fallbackCanvas = useMemo(() => deriveCanvasFromOutput(architectureOutput), [architectureOutput]);

  const metisScore = activeRun?.health_score ?? null;
  const costMonthly = activeRun?.estimated_monthly_cost ?? costOutput?.estimates?.[0]?.monthly_total ?? null;
  const monteCarlo = activeRun?.cost_breakdown?.monte_carlo ?? costOutput?.monte_carlo ?? null;

  const compactDepartmentLabel = (department: string): string => {
    const lowered = department.toLowerCase();
    if (lowered.includes("architecture")) return "Architecture";
    if (lowered.includes("security")) return "Security";
    if (lowered.includes("finops") || lowered.includes("economics")) return "FinOps";
    if (lowered.includes("platform") || lowered.includes("sre")) return "Platform SRE";
    return department;
  };

  const presentationLogs = useMemo(() => {
    const items: string[] = [];
    if (boardroomOutput && typeof boardroomOutput === "object") {
      const responses = boardroomOutput.transcript || boardroomOutput.responses || {};
      if (responses.architect) items.push(`Architect: ${responses.architect}`);
      if (responses.security) items.push(`Security Lead: ${responses.security}`);
      if (responses.finops) items.push(`FinOps Lead: ${responses.finops}`);
      if (boardroomOutput.chairperson_synthesis) {
        items.push(`Chairperson Synthesis: ${boardroomOutput.chairperson_synthesis}`);
      }
    }
    if (firmSignOffs && firmSignOffs.departments.length > 0) {
      const approvedCount = firmSignOffs.departments.filter((d) => d.status === "APPROVED").length;
      items.push(
        `Firm Sign-Off Ledger (${firmSignOffs.overall_status}): ${approvedCount}/${firmSignOffs.departments.length} engineering practices approved across Architecture, Security, FinOps, and Platform SRE.`
      );
    }
    if (remediationOutput && typeof remediationOutput === "object") {
      items.push(
        `Self-Healing Terraform (${remediationOutput.validation_mode || "verified"}): ${
          remediationOutput.valid ? "Valid" : "Needs review"
        } after ${remediationOutput.iterations ?? 1} pass(es).`
      );
    }
    if (activeRun?.summary) {
      items.push(activeRun.summary);
    }
    return items.length > 0
      ? items
      : ["Run the architecture workflow on a project to populate live boardroom critiques and topology metrics."];
  }, [boardroomOutput, firmSignOffs, remediationOutput, activeRun?.summary]);

  useEffect(() => {
    if (!isOpen || !isPlaying) return;
    const timer = window.setInterval(() => setActiveStep((value) => value + 1), 4_500);
    return () => window.clearInterval(timer);
  }, [isOpen, isPlaying]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0b0a09] text-[#ece5da]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#0b0a09]/90 px-6 py-4 backdrop-blur-md lg:px-8">
        <div className="flex items-center gap-4">
          <span className="rounded-full border border-[#ff5e46]/40 bg-[#ff5e46]/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#ff8a76]">
            Presentation mode
          </span>
          <h2 className="font-display text-2xl leading-none tracking-[-0.02em]">
            {activeProject?.name || "Architecture Workspace"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-full border border-white/10 px-3.5 py-1.5 text-xs text-[#9b9284]">
            <Zap className="h-3.5 w-3.5 text-[#ff8a76]" />
            <span>
              Score{" "}
              <strong className="text-[#ff8a76]">
                {metisScore != null ? `${metisScore}/100` : "Pending"}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-white/10 px-3.5 py-1.5 text-xs text-[#9b9284]">
            <DollarSign className="h-3.5 w-3.5 text-[#8fb8a6]" />
            <span>
              Cost{" "}
              <strong className="text-[#8fb8a6]">
                {costMonthly != null ? `$${Math.round(costMonthly).toLocaleString()}/mo` : "—"}
              </strong>
              {monteCarlo?.p50_estimated_usd != null && monteCarlo?.p90_worst_case_usd != null ? (
                <span className="ml-1.5 text-[11px] text-[#9b9284]">
                  (P50 ${Math.round(monteCarlo.p50_estimated_usd).toLocaleString()} · P90 $
                  {Math.round(monteCarlo.p90_worst_case_usd).toLocaleString()})
                </span>
              ) : null}
            </span>
          </div>
          <button
            onClick={onClose}
            className="ml-1 rounded-full border border-white/10 p-2.5 text-[#9b9284] transition-colors hover:border-white/25 hover:text-white"
            title="Exit Presentation Mode"
            aria-label="Exit presentation mode"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      {firmSignOffs && firmSignOffs.departments.length > 0 && (
        <section
          aria-label="Departmental Sign-Off Ledger"
          className="border-b border-white/10 bg-[#12100e]/95 px-6 py-2.5 lg:px-8"
        >
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {firmSignOffs.departments.map((entry) => {
              const approved = entry.status === "APPROVED";
              return (
                <div
                  key={entry.department}
                  title={`${entry.department} (${entry.lead_persona}) — ${entry.deliverable_summary}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#ece5da]">
                        {compactDepartmentLabel(entry.department)}
                      </span>
                      <span className="truncate text-[10px] text-[#9b9284]">· {entry.lead_persona}</span>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[10.5px] text-[#c9c0b2]">{entry.key_metric}</p>
                  </div>
                  <span
                    className={
                      approved
                        ? "inline-flex shrink-0 items-center gap-1 rounded-full border border-[#8fb8a6]/40 bg-[#8fb8a6]/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-[#8fb8a6]"
                        : "inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-amber-300"
                    }
                  >
                    {approved ? <CheckCircle2 className="h-2.5 w-2.5" /> : <AlertCircle className="h-2.5 w-2.5" />}
                    {entry.status}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <main className="flex-1 p-4 lg:p-6">
        <div className="h-full overflow-hidden rounded-2xl border border-white/10 bg-[#12100e]">
          {isLoading ? (
            <div className="flex h-full items-center justify-center gap-3 text-sm text-[#9b9284]">
              <Loader2 className="h-5 w-5 animate-spin text-[#ff8a76]" />
              Loading live architecture topology…
            </div>
          ) : archArtifact && activeProject?.id ? (
            <ArchitectureCanvasLoader
              artifactId={archArtifact.id}
              projectId={activeProject.id}
              readOnly
            />
          ) : fallbackCanvas.nodes.length > 0 ? (
            <ArchitectureCanvas architectureData={fallbackCanvas} readOnly />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
              <p className="font-display text-2xl text-[#ece5da]">No completed architecture run yet</p>
              <p className="max-w-md text-sm text-[#9b9284]">
                Create a project or run the Metis pipeline to present its live service graph, cost distribution, and Chairperson decisions.
              </p>
            </div>
          )}
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 bg-[#0b0a09]/90 px-6 py-4 backdrop-blur-md lg:px-8">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsPlaying((value) => !value)}
            aria-label={isPlaying ? "Pause presentation" : "Play presentation"}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#ff5e46] text-[#12100e] transition-transform hover:scale-105"
          >
            {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
          </button>
          <span className="text-xs text-[#9b9284]">
            {isPlaying ? "Replaying live boardroom highlights" : "Replay paused"}
          </span>
        </div>

        <div className="max-w-3xl flex-1 truncate rounded-full border border-white/10 px-4 py-2.5 text-xs leading-relaxed text-[#9b9284]">
          {presentationLogs[activeStep % presentationLogs.length]}
        </div>

        <button
          onClick={() => setActiveStep((value) => value + 1)}
          className="rounded-full border border-white/10 px-4 py-2.5 text-xs font-semibold text-[#ece5da] transition-colors hover:border-[#ff5e46] hover:text-[#ff8a76]"
        >
          Next stage →
        </button>
      </footer>
    </div>
  );
}
