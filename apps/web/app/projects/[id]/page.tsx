"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useSearchParams, useRouter, usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Loader2,
  MessageSquare,
  Play,
  RefreshCw,
  Sparkles,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui";
import type { GuideQuickAction, GuideRequest } from "@/components/metis-copilot";
import { OutputEvidence } from "@/components/output-evidence";
import { WorkflowProgress, WorkspaceSkeleton } from "@/components/workflow-progress";
import { asArray, Card, DetailRow, EmptyState, getOutput } from "@/components/workspace-primitives";
import { useTheme } from "@/lib/theme-context";
import { useMetisStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { getBootData } from "@/lib/api/client";
import { getProject, type Project } from "@/lib/api/projects";
import { getWorkflowRun, startWorkflow } from "@/lib/api/workflows";
import type { WorkflowRun } from "@/lib/api/workflows";

const MetisCopilot = dynamic(
  () => import("@/components/metis-copilot").then((mod) => mod.MetisCopilot),
  { ssr: false }
);

const StreamingConsole = dynamic(
  () => import("@/components/StreamingConsole").then((mod) => mod.StreamingConsole),
  { ssr: false }
);

const WorkspaceTabView = dynamic(
  () => import("@/components/workspace-tab-views").then((mod) => mod.WorkspaceTabView),
  { ssr: false, loading: () => <WorkspaceSkeleton /> }
);

const ArtifactCenter = dynamic(
  () => import("@/components/artifact-center").then((mod) => mod.ArtifactCenter),
  { ssr: false, loading: () => <LoadingPanel className="min-h-[320px]" label="Loading artifacts" /> }
);

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "requirements", label: "Requirements" },
  { id: "patterns", label: "Patterns" },
  { id: "architecture", label: "Architecture" },
  { id: "risks", label: "Risks" },
  { id: "compliance", label: "Compliance" },
  { id: "cost", label: "Cost" },
  { id: "decisions", label: "ADRs" },
  { id: "artifacts", label: "Artifacts" },
];

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function scoreColor(value?: number | null): string {
  if (value == null) return "text-secondary";
  if (value >= 80) return "text-accent";
  if (value >= 60) return "text-amber-400";
  return "text-primary";
}

function scoreBar(value?: number | null): string {
  if (value == null) return "bg-border";
  if (value >= 80) return "bg-accent";
  if (value >= 60) return "bg-amber-500";
  return "bg-primary";
}

export default function ProjectWorkspace() {
  const params = useParams();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, authLoading } = useTheme();
  const isPresentationMode = useMetisStore((state) => state.isPresentationMode);
  const setPresentationMode = useMetisStore((state) => state.setPresentationMode);

  const activeTab = searchParams.get("tab") || "overview";
  const runId = searchParams.get("run");
  const hackathonMode = searchParams.get("hackathon") === "1";
  const projectId = params.id as string;

  const [guideRequest, setGuideRequest] = useState<GuideRequest | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [copilotMounted, setCopilotMounted] = useState(false);
  // A hackathon link opens straight onto a completed seed run; replay it so the
  // streamed console is visible without the visitor having to start a pipeline.
  const [currentRunId, setCurrentRunId] = useState<string | null>(
    hackathonMode && runId ? runId : null
  );
  const [isRunning, setIsRunning] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);
  const [currentStage, setCurrentStage] = useState<string | null>(null);
  const [pipelineError, setPipelineError] = useState<string | null>(null);
  const [detailsReady, setDetailsReady] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) router.replace("/login");
  }, [user, authLoading, router]);

  useEffect(() => {
    return () => setPresentationMode(false);
  }, [setPresentationMode]);

  const { data: project, isLoading: isProjectLoading } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject(projectId),
    enabled: !!user,
    initialData: getBootData<Project>("project", projectId) ?? undefined,
    staleTime: 30_000,
  });

  const effectiveRunId = runId || project?.workflow_runs?.[0]?.id || null;

  const { data: run, isLoading: isRunLoading } = useQuery({
    queryKey: ["workflowRun", effectiveRunId],
    queryFn: () => getWorkflowRun(effectiveRunId!),
    enabled: !!effectiveRunId,
    initialData: effectiveRunId
      ? getBootData<WorkflowRun>("run", effectiveRunId) ?? undefined
      : undefined,
    staleTime: 30_000,
  });

  // Paint the workspace header first, then mount the rest once the main thread
  // is idle so the heading is not blocked behind the full workspace render.
  useEffect(() => {
    if (!project || detailsReady) return;
    let cancelled = false;
    let idle = 0;
    let timer = 0;
    const reveal = () => {
      if (!cancelled) setDetailsReady(true);
    };
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        if (typeof window.requestIdleCallback === "function") {
          idle = window.requestIdleCallback(reveal, { timeout: 1500 });
        } else {
          reveal();
        }
      }, 0);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
    };
  }, [project, detailsReady]);

  const guideQuickActions = useMemo(
    () => buildGuideQuickActions(activeTab, project?.name ?? ""),
    [activeTab, project?.name]
  );

  const setActiveTab = (tab: string) => {
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.set("tab", tab);
    router.push(`${pathname}?${nextParams.toString()}`);
  };

  const openGuide = () => {
    setCopilotMounted(true);
    setGuideOpen(true);
  };

  const triggerGuideExplain = (topic: string, prompt: string) => {
    openGuide();
    setGuideRequest({ mode: "contextual", topic, prompt, nonce: Date.now() });
  };

  const handleRunPipeline = async () => {
    setPipelineError(null);
    setIsRunning(true);
    setCurrentStage("requirements");
    try {
      const newRun = await startWorkflow(projectId);
      setCurrentRunId(newRun.id);
    } catch (error) {
      setPipelineError(
        error instanceof Error && error.message
          ? error.message
          : "Could not start the pipeline. Check the API connection and try again."
      );
      setCurrentStage(null);
      setIsRunning(false);
    }
  };

  const handleStreamComplete = () => {
    setIsRunning(false);
    setCurrentStage(null);
    queryClient.invalidateQueries({ queryKey: ["project", projectId] });
    if (currentRunId) {
      queryClient.invalidateQueries({ queryKey: ["workflowRun", currentRunId] });
    }
    setActiveTab("overview");
  };

  const handleStreamError = (message?: string) => {
    setIsRunning(false);
    setPipelineError(
      message || "The pipeline stopped before completing. Check the run log and retry."
    );
  };

  const runError =
    pipelineError ||
    (run?.status === "failed"
      ? "The last pipeline run stopped before completing. Review the log and run it again."
      : null);

  const handleReplayPresentation = () => {
    const replayRunId = effectiveRunId || currentRunId;
    if (!replayRunId) return;
    setCurrentRunId(replayRunId);
    // Remount the console so Replay restarts an already-finished stream.
    setReplayNonce((value) => value + 1);
    setIsRunning(true);
  };

  if (isProjectLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!project) return null;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <header className="shrink-0 border-b border-border bg-background/90 backdrop-blur-xl">
        <div className="mx-auto max-w-[1180px] px-5 pt-4 lg:px-10">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-2 text-[11px] text-secondary">
              <Link href="/projects" prefetch={false} className="shrink-0 transition-colors hover:text-foreground">
                Projects
              </Link>
              <ChevronRight className="h-3 w-3 shrink-0 text-border" />
              <span className="truncate font-medium text-foreground/75">{project.name}</span>
            </div>
            <span className="hidden shrink-0 text-[11px] text-secondary sm:block">
              {run ? `Run v${run.version ?? 1}` : "No run yet"}
              {run?.started_at ? ` · ${formatDate(run.started_at)}` : ""}
            </span>
          </div>

          <div className="flex flex-col gap-5 pt-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {run?.status ? (
                  <span
                    className={
                      run.status === "completed"
                        ? "tag tag-accent"
                        : run.status === "failed"
                          ? "tag border-primary/30 bg-primary/[0.06] text-primary"
                          : "tag"
                    }
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                    {run.status}
                  </span>
                ) : null}
                {project.is_demo && <span className="tag">Demo</span>}
                {project.frameworks?.length ? (
                  <span className="text-[11px] text-secondary">
                    {project.frameworks.join(" · ")}
                  </span>
                ) : null}
              </div>
              <h1 className="mt-2.5 truncate font-display text-[clamp(1.9rem,3.2vw,2.7rem)] leading-[1] tracking-[-0.03em] text-foreground">
                {project.name}
              </h1>
              <p className="mt-1.5 line-clamp-1 text-[13px] text-secondary">
                {project.description || "Architecture workspace"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isPresentationMode && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => (guideOpen ? setGuideOpen(false) : openGuide())}
                  >
                    <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
                    Ask Metis
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setPresentationMode(true)}
                    disabled={!run}
                  >
                    <Activity className="mr-1.5 h-3.5 w-3.5" />
                    Present
                  </Button>
                  <Button size="sm" onClick={handleRunPipeline} disabled={isRunning}>
                    {isRunning ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Zap className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {isRunning ? "Running…" : "Run pipeline"}
                  </Button>
                </>
              )}
              {isPresentationMode && (
                <>
                  <Button size="sm" variant="outline" onClick={handleReplayPresentation}>
                    <Play className="mr-1.5 h-3.5 w-3.5" />
                    Replay
                  </Button>
                  <Button size="sm" onClick={() => setPresentationMode(false)}>
                    Exit presentation
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            <ScoreCell label="Health" value={run?.health_score} />
            <ScoreCell label="Security" value={run?.security_score} />
            <ScoreCell label="Scalability" value={run?.scalability_score} />
            <ScoreCell
              label="Monthly cost"
              value={run?.estimated_monthly_cost}
              format={(value) => `$${Math.round(value).toLocaleString()}`}
            />
            <div className="col-span-2 rounded-xl border border-border bg-surface px-4 py-3 shadow-xs sm:col-span-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-medium text-secondary">Provider</p>
                {run?.execution_time_ms?.execution_mode === "deterministic_fallback" && (
                  <span
                    title={
                      Object.values(run.execution_time_ms.fallback_reasons || {}).join("; ") ||
                      "Fell back to deterministic rule engine after live provider failure"
                    }
                    className="rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[8px] uppercase text-amber-400"
                  >
                    Fallback
                  </span>
                )}
              </div>
              <p className="mt-1.5 truncate text-[15px] font-medium capitalize text-foreground">
                {run?.provider_used ?? "—"}
              </p>
            </div>
          </div>

          {!isPresentationMode && (
            <nav
              className="mt-4 flex gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-1 custom-scrollbar"
              aria-label="Workspace sections"
            >
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "shrink-0 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-all",
                    activeTab === tab.id
                      ? "bg-primary/[0.08] text-primary shadow-xs"
                      : "text-secondary hover:bg-surface-elevated hover:text-foreground"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          )}
          <div className="h-4" />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto custom-scrollbar">
        <div className="mx-auto max-w-[1180px] space-y-5 px-5 py-6 lg:px-10">
          {!isPresentationMode && runError && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary/[0.05] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div>
                  <p className="text-[12.5px] font-medium text-foreground">Pipeline needs attention</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-secondary">{runError}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button size="sm" onClick={handleRunPipeline} disabled={isRunning}>
                  <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", isRunning && "animate-spin")} />
                  Retry
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPipelineError(null)}>
                  Dismiss
                </Button>
              </div>
            </div>
          )}

          {detailsReady ? (
            <>
          {!isPresentationMode && (
            <WorkflowProgress
              run={run}
              activeTab={activeTab}
              isRunning={isRunning}
              currentStage={currentStage}
              onSelectStage={setActiveTab}
            />
          )}

          {currentRunId && !isPresentationMode && (
            <StreamingConsole
              runId={currentRunId}
              onComplete={handleStreamComplete}
              onError={handleStreamError}
              onStage={setCurrentStage}
              hackathonMode={hackathonMode}
            />
          )}

          {isPresentationMode ? (
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
              {currentRunId ? (
                <div className="xl:order-2 xl:sticky xl:top-2 xl:max-h-[calc(100vh-1.5rem)] xl:overflow-y-auto custom-scrollbar">
                  <StreamingConsole
                    key={`presentation-replay-${replayNonce}`}
                    runId={currentRunId}
                    onComplete={handleStreamComplete}
                    onError={handleStreamError}
                    onStage={setCurrentStage}
                    hackathonMode={hackathonMode}
                  />
                </div>
              ) : null}
              <div className="xl:order-1">
                <ArtifactCenter run={run || ({ artifacts: [] } as any)} presentationMode />
              </div>
            </div>
          ) : (
            <WorkspaceTab
              activeTab={activeTab}
              project={project}
              run={run}
              isRunLoading={isRunLoading}
              isRunning={isRunning}
              currentStage={currentStage}
              onExplain={triggerGuideExplain}
              onRunPipeline={handleRunPipeline}
            />
          )}
            </>
          ) : (
            <div className="min-h-[420px]" aria-hidden />
          )}
        </div>
      </div>

      {!isPresentationMode && (
        <>
          {!copilotMounted && (
            <button
              type="button"
              onClick={openGuide}
              className="fixed bottom-5 right-5 z-[100] inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2.5 text-[12px] font-medium text-foreground shadow-card transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:text-primary"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              Ask Metis
            </button>
          )}
          {copilotMounted && (
            <MetisCopilot
              projectId={projectId}
              projectName={project.name}
              runId={effectiveRunId ?? undefined}
              activeTab={activeTab}
              quickActions={guideQuickActions}
              open={guideOpen}
              onOpenChange={setGuideOpen}
              request={guideRequest}
            />
          )}
        </>
      )}
    </div>
  );
}

function LoadingPanel({ className, label }: { className?: string; label: string }) {
  return (
    <div
      className={cn(
        "flex min-h-[160px] items-center justify-center rounded-xl border border-border bg-surface",
        className
      )}
      role="status"
    >
      <Loader2 className="h-5 w-5 animate-spin text-secondary" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

function ScoreCell({
  label,
  value,
  format,
}: {
  label: string;
  value?: number | null;
  format?: (value: number) => string;
}) {
  const showBar = !format && value != null;
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3 shadow-xs">
      <p className="text-[10px] font-medium text-secondary">{label}</p>
      <p className={cn("stat-value mt-1.5 text-[22px]", scoreColor(value))}>
        {value == null ? "—" : format ? format(value) : `${value}`}
      </p>
      {showBar ? (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-border/70">
          <div
            className={cn("h-full rounded-full", scoreBar(value))}
            style={{ width: `${Math.max(3, Math.min(100, value))}%` }}
          />
        </div>
      ) : (
        <div className="mt-2 h-1" aria-hidden />
      )}
    </div>
  );
}

function WorkspaceTab({
  activeTab,
  project,
  run,
  isRunLoading,
  isRunning,
  currentStage,
  onExplain,
  onRunPipeline,
}: {
  activeTab: string;
  project: any;
  run?: WorkflowRun;
  isRunLoading: boolean;
  isRunning: boolean;
  currentStage?: string | null;
  onExplain: (topic: string, prompt: string) => void;
  onRunPipeline: () => void;
}) {
  if (isRunLoading) {
    return <WorkspaceSkeleton activeStage={currentStage} />;
  }

  if (!run) {
    return (
      <EmptyState
        title="No workflow run yet"
        description="Run the pipeline to generate requirements, architecture, risks, compliance findings, cost models, and artifacts."
        action={
          <Button onClick={onRunPipeline}>
            <Zap className="mr-2 h-4 w-4" />
            Run pipeline
          </Button>
        }
      />
    );
  }

  const tabAgents: Record<string, string[]> = {
    requirements: ["requirements"],
    patterns: ["pattern_selection"],
    architecture: ["architecture"],
    risks: ["risks", "threat_modeling"],
    compliance: ["compliance"],
    cost: ["cost_modeling"],
    decisions: ["adrs"],
    artifacts: ["delivery"],
  };
  const requiredAgents = tabAgents[activeTab];
  const tabHasOutput =
    !requiredAgents ||
    requiredAgents.some((name) => run.agent_outputs?.some((output) => output.agent_name === name));

  if (isRunning && requiredAgents && !tabHasOutput) {
    return <WorkspaceSkeleton activeStage={currentStage} />;
  }

  const isOverview = activeTab === "overview" || !TABS.some((tab) => tab.id === activeTab);
  const content = isOverview ? (
    <OverviewTab project={project} run={run} onExplain={onExplain} />
  ) : (
    <WorkspaceTabView activeTab={activeTab} project={project} run={run} onExplain={onExplain} />
  );

  return (
    <div className="space-y-4">
      <OutputEvidence run={run} agent={requiredAgents?.[0]} />
      {content}
    </div>
  );
}

function OverviewTab({
  project,
  run,
  onExplain,
}: {
  project: any;
  run: WorkflowRun;
  onExplain: (topic: string, prompt: string) => void;
}) {
  const counts = [
    { label: "Requirements", value: getOutput(run, "requirements") },
    { label: "Patterns", value: getOutput(run, "pattern_selection") },
    { label: "Boardroom Debate", value: getOutput(run, "boardroom_debate") },
    { label: "Architecture", value: getOutput(run, "architecture") },
    { label: "Risks", value: getOutput(run, "risks") },
    { label: "Compliance", value: getOutput(run, "compliance") },
    { label: "Terraform Remediation", value: getOutput(run, "terraform_remediation") },
    { label: "Delivery", value: getOutput(run, "delivery") },
  ];

  return (
    <div className="space-y-5">
      <Card
        title="Executive summary"
        description="What this architecture delivers and why."
        action={
          <Button size="sm" variant="ghost" onClick={() => onExplain("Executive Summary", "Explain this architecture summary")}>
            Explain
          </Button>
        }
      >
        <p className="text-sm leading-relaxed text-foreground/90">
          {run.summary || project.description || "No summary was recorded for this run."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {asArray<string>(project.frameworks).map((framework) => (
            <span key={framework} className="tag">
              {framework}
            </span>
          ))}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Health assessment" className="lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              ["Health", run.health_score],
              ["Security", run.security_score],
              ["Scalability", run.scalability_score],
              ["Reliability", run.reliability_score],
              ["Cost efficiency", run.cost_efficiency_score],
              ["Maintainability", run.maintainability_score],
            ].map(([label, value]) => (
              <div key={label as string} className="rounded-xl border border-border bg-surface-elevated px-3.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-secondary">{label}</span>
                  <span className={cn("text-[13px] font-semibold tabular-nums", scoreColor(value as number | null))}>
                    {value == null ? "—" : `${value}/100`}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border/70">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      (value as number) >= 80 ? "bg-accent" : (value as number) >= 60 ? "bg-amber-500" : "bg-primary"
                    )}
                    style={{ width: `${Math.max(0, Math.min(100, (value as number) || 0))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Run details">
          <dl className="space-y-3 text-sm">
            <DetailRow label="Version" value={`v${run.version ?? 1}`} />
            <DetailRow label="Provider" value={run.provider_used || "—"} />
            <DetailRow label="Started" value={formatDate(run.started_at)} />
            <DetailRow label="Completed" value={formatDate(run.completed_at)} />
            <DetailRow
              label="Monthly cost"
              value={run.estimated_monthly_cost != null ? `$${Math.round(run.estimated_monthly_cost).toLocaleString()}` : "—"}
            />
          </dl>
        </Card>
      </div>

      <Card title="Generated outputs" description="Every section below is backed by an agent output.">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {counts.map((item) => (
            <div key={item.label} className="flex items-center justify-between rounded-xl border border-border bg-surface-elevated px-3.5 py-2.5">
              <span className="text-[12.5px] text-foreground/85">{item.label}</span>
              {item.value ? (
                <CheckCircle2 className="h-4 w-4 text-accent" />
              ) : (
                <span className="text-[10.5px] text-secondary">
                  Not generated
                </span>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function buildGuideQuickActions(activeTab: string, projectName: string): GuideQuickAction[] {
  const shared = [
    {
      id: "project-risk",
      label: "Biggest risk",
      topic: "Deployment Risk",
      prompt: "What is the biggest deployment risk?",
    },
    {
      id: "project-adr",
      label: "Explain ADR",
      topic: "Architecture Decision Record",
      prompt: "Explain this ADR",
    },
  ];

  const tabActions: Record<string, GuideQuickAction[]> = {
    overview: [
      {
        id: "overview-summary",
        label: "Explain summary",
        topic: "Project Summary",
        prompt: `Explain the current architecture summary for ${projectName}`,
      },
      {
        id: "overview-score",
        label: "Explain score",
        topic: "Health Score",
        prompt: "Explain this score",
      },
    ],
    requirements: [
      {
        id: "requirements-why",
        label: "Explain requirements",
        topic: "Requirements",
        prompt: "Explain these requirements",
      },
    ],
    patterns: [
      {
        id: "patterns-why",
        label: "Why these patterns",
        topic: "Pattern Selection",
        prompt: "Why were these patterns chosen?",
      },
    ],
    architecture: [
      {
        id: "architecture-recommendation",
        label: "Explain architecture",
        topic: "Architecture Recommendation",
        prompt: "Explain this architecture",
      },
    ],
    risks: [
      {
        id: "risks-threat",
        label: "Explain threat",
        topic: "Threat Model",
        prompt: "Explain this threat",
      },
    ],
    compliance: [
      {
        id: "compliance-gap",
        label: "Top gap",
        topic: "Compliance Gap",
        prompt: "Which compliance gap should we close first?",
      },
    ],
    cost: [
      {
        id: "cost-driver",
        label: "Top cost driver",
        topic: "Cost Drivers",
        prompt: "Which service contributes most to cost?",
      },
    ],
    decisions: [
      {
        id: "decisions-consequences",
        label: "Decision impact",
        topic: "Decision Consequences",
        prompt: "What consequences should we plan for?",
      },
    ],
    artifacts: [
      {
        id: "artifacts-map",
        label: "Artifact traceability",
        topic: "Artifacts",
        prompt: "Which artifact should I review next?",
      },
    ],
  };

  return [...(tabActions[activeTab] || tabActions.overview), ...shared];
}
