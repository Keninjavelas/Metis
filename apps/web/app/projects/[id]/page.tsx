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
  Database,
  Loader2,
  MessageSquare,
  Play,
  RefreshCw,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui";
import { MetisCopilot, type GuideQuickAction, type GuideRequest } from "@/components/metis-copilot";
import { OutputEvidence } from "@/components/output-evidence";
import { StreamingConsole } from "@/components/StreamingConsole";
import { WorkflowProgress, WorkspaceSkeleton } from "@/components/workflow-progress";
import { useTheme } from "@/lib/theme-context";
import { useMetisStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { getProject } from "@/lib/api/projects";
import { getWorkflowRun, startWorkflow } from "@/lib/api/workflows";
import type { WorkflowRun } from "@/lib/api/workflows";

const ArchitectureCanvasLoader = dynamic(
  () => import("@/components/ArchitectureCanvasLoader").then((mod) => mod.ArchitectureCanvasLoader),
  { ssr: false, loading: () => <LoadingPanel className="h-full" label="Loading service topology" /> }
);

const ArtifactCenter = dynamic(
  () => import("@/components/artifact-center").then((mod) => mod.ArtifactCenter),
  { ssr: false, loading: () => <LoadingPanel className="min-h-[320px]" label="Loading artifacts" /> }
);

const SecurityRegister = dynamic(
  () => import("@/components/security-register").then((mod) => mod.SecurityRegister),
  { ssr: false, loading: () => <LoadingPanel className="min-h-[180px]" label="Loading security register" /> }
);

const ComplianceReport = dynamic(
  () => import("@/components/security-register").then((mod) => mod.ComplianceReport),
  { ssr: false, loading: () => <LoadingPanel className="min-h-[180px]" label="Loading compliance report" /> }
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

function getOutput(run: WorkflowRun | undefined, agentName: string): any {
  return run?.agent_outputs?.find((output) => output.agent_name === agentName)?.json_output ?? null;
}

function asArray<T = any>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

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
  if (value >= 60) return "text-amber-600 dark:text-amber-400";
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
  // A hackathon link opens straight onto a completed seed run; replay it so the
  // streamed console is visible without the visitor having to start a pipeline.
  const [currentRunId, setCurrentRunId] = useState<string | null>(
    hackathonMode && runId ? runId : null
  );
  const [isRunning, setIsRunning] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);
  const [currentStage, setCurrentStage] = useState<string | null>(null);
  const [pipelineError, setPipelineError] = useState<string | null>(null);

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
  });

  const effectiveRunId = runId || project?.workflow_runs?.[0]?.id || null;

  const { data: run, isLoading: isRunLoading } = useQuery({
    queryKey: ["workflowRun", effectiveRunId],
    queryFn: () => getWorkflowRun(effectiveRunId!),
    enabled: !!effectiveRunId,
  });

  const guideQuickActions = useMemo(
    () => buildGuideQuickActions(activeTab, project?.name ?? ""),
    [activeTab, project?.name]
  );

  const setActiveTab = (tab: string) => {
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.set("tab", tab);
    router.push(`${pathname}?${nextParams.toString()}`);
  };

  const triggerGuideExplain = (topic: string, prompt: string) => {
    setGuideOpen(true);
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
                  <Button size="sm" variant="outline" onClick={() => setGuideOpen((open) => !open)}>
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
              <p className="text-[10px] font-medium text-secondary">Provider</p>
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
        </div>
      </div>

      {!isPresentationMode && (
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

  const content = (() => {
    switch (activeTab) {
      case "requirements":
        return <RequirementsTab project={project} run={run} />;
      case "patterns":
        return <PatternsTab run={run} onExplain={onExplain} />;
      case "architecture":
        return <ArchitectureTab run={run} onExplain={onExplain} />;
      case "risks":
        return <RisksTab run={run} onExplain={onExplain} />;
      case "compliance":
        return <ComplianceTab project={project} run={run} onExplain={onExplain} />;
      case "cost":
        return <CostTab run={run} onExplain={onExplain} />;
      case "decisions":
        return <DecisionsTab run={run} onExplain={onExplain} />;
      case "artifacts":
        return <ArtifactCenter run={run} />;
      default:
        return <OverviewTab project={project} run={run} onExplain={onExplain} />;
    }
  })();

  return (
    <div className="space-y-4">
      <OutputEvidence run={run} agent={requiredAgents?.[0]} />
      {content}
    </div>
  );
}

function Card({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("overflow-hidden rounded-2xl border border-border bg-surface shadow-card", className)}>
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div>
          <h2 className="font-display text-[21px] leading-tight tracking-[-0.015em] text-foreground">
            {title}
          </h2>
          {description && <p className="mt-1 text-[12px] leading-relaxed text-secondary">{description}</p>}
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-16 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 font-mono text-[10px] font-medium text-primary">
        00
      </span>
      <h3 className="mt-4 font-display text-2xl leading-tight text-foreground">{title}</h3>
      <p className="mt-2 max-w-md text-[13px] leading-relaxed text-secondary">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

function StringList({ items, emptyLabel = "None recorded." }: { items: unknown; emptyLabel?: string }) {
  const list = asArray<string>(items);
  if (!list.length) return <p className="text-sm text-secondary">{emptyLabel}</p>;
  return (
    <ul className="space-y-2">
      {list.map((item, index) => (
        <li key={`${index}-${String(item).slice(0, 24)}`} className="flex gap-3 text-[13px] leading-relaxed text-foreground/85">
          <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary/80" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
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
    { label: "Architecture", value: getOutput(run, "architecture") },
    { label: "Risks", value: getOutput(run, "risks") },
    { label: "Compliance", value: getOutput(run, "compliance") },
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

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-xs text-secondary">{label}</dt>
      <dd className="truncate text-right text-sm font-medium text-foreground">{value}</dd>
    </div>
  );
}

function RequirementsTab({ project, run }: { project: any; run: WorkflowRun }) {
  const requirements = getOutput(run, "requirements");
  if (!requirements) {
    return <EmptyState title="No requirements output" description="Re-run the pipeline to extract requirements from the project brief." />;
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Functional requirements">
          <StringList items={requirements.functional_requirements} />
        </Card>
        <Card title="Non-functional requirements">
          <StringList items={requirements.non_functional_requirements} />
        </Card>
        <Card title="Constraints">
          <StringList items={requirements.constraints} />
        </Card>
        <Card title="Assumptions">
          <StringList items={requirements.assumptions} />
        </Card>
      </div>
      <Card title="Stakeholders">
        <StringList items={requirements.stakeholders} />
      </Card>
      <Card title="Source brief" description={project.source_filename ? `Uploaded as ${project.source_filename}` : undefined}>
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/85">
          {project.source_text || "No source brief recorded."}
        </p>
      </Card>
    </div>
  );
}

function PatternsTab({ run, onExplain }: { run: WorkflowRun; onExplain: (topic: string, prompt: string) => void }) {
  const selection = getOutput(run, "pattern_selection");
  if (!selection) {
    return <EmptyState title="No patterns output" description="Re-run the pipeline to select architecture patterns for this project." />;
  }

  return (
    <div className="space-y-5">
      <Card
        title="Selected patterns"
        description={selection.reasoning}
        action={
          <Button size="sm" variant="ghost" onClick={() => onExplain("Pattern Selection", "Why were these patterns chosen?")}>
            Explain
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {asArray(selection.patterns).map((pattern, index) => (
            <div key={`${pattern.name}-${index}`} className="rounded-xl border border-border bg-surface-elevated p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-display text-lg leading-tight text-foreground">{pattern.name}</h3>
                <span className="font-mono text-[10px] text-secondary">
                  P{String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <p className="mt-2 text-[12.5px] leading-relaxed text-secondary">{pattern.description}</p>
              {asArray<string>(pattern.required_components).length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {asArray<string>(pattern.required_components).map((component) => (
                    <span key={component} className="tag">
                      {component}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
          {!asArray(selection.patterns).length && <p className="text-sm text-secondary">No patterns recorded.</p>}
        </div>
      </Card>
    </div>
  );
}

function ArchitectureTab({ run, onExplain }: { run: WorkflowRun; onExplain: (topic: string, prompt: string) => void }) {
  const architecture = getOutput(run, "architecture");
  if (!architecture) {
    return <EmptyState title="No architecture output" description="Re-run the pipeline to generate the service topology." />;
  }

  const architectureArtifact = run.artifacts?.find((artifact) => artifact.file_name === "architecture.json");

  return (
    <div className="space-y-5">
      {architectureArtifact && (
        <Card
          title="Service topology"
          description="Drag to rearrange, scroll to zoom, then export to PNG, SVG, PDF, or Draw.io."
        >
          <div className="h-[520px]">
            <ArchitectureCanvasLoader
              artifactId={architectureArtifact.id}
              projectId={run.project_id}
              readOnly={false}
            />
          </div>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Fact label="Deployment model" value={architecture.deployment_model || "—"} />
        <Fact label="Infrastructure" value={architecture.infrastructure_provider || "—"} />
        <Fact label="Scaling" value={architecture.scaling_strategy || "—"} />
      </div>

      <Card
        title="Services"
        description="Responsibilities generated for this architecture."
        action={
          <Button size="sm" variant="ghost" onClick={() => onExplain("Architecture", "Explain this architecture")}>
            Explain
          </Button>
        }
      >
        <div className="divide-y divide-border">
          {asArray(architecture.services).map((service, index) => (
            <div key={`${service.name}-${index}`} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-4">
              <span className="w-40 shrink-0 font-mono text-2xs uppercase tracking-[0.1em] text-foreground">
                {service.name}
              </span>
              <span className="text-sm leading-relaxed text-secondary">{service.responsibility}</span>
            </div>
          ))}
          {!asArray(architecture.services).length && <p className="text-sm text-secondary">No services recorded.</p>}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Datastores">
          <div className="space-y-3">
            {asArray(architecture.datastores).map((store, index) => (
              <div key={`${store.name}-${index}`} className="flex items-start gap-3">
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                <div>
                  <p className="text-sm font-medium text-foreground">{store.name}</p>
                  <p className="text-sm text-secondary">{store.purpose}</p>
                </div>
              </div>
            ))}
            {!asArray(architecture.datastores).length && <p className="text-sm text-secondary">No datastores recorded.</p>}
          </div>
        </Card>

        <Card title="APIs">
          <div className="space-y-3">
            {asArray(architecture.apis).map((api, index) => (
              <div key={`${api.name}-${index}`} className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-foreground">{api.name}</p>
                  <p className="text-sm text-secondary">{api.description}</p>
                </div>
                <span className="tag shrink-0">{api.protocol || "HTTP"}</span>
              </div>
            ))}
            {!asArray(architecture.apis).length && <p className="text-sm text-secondary">No APIs recorded.</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3.5 shadow-xs">
      <p className="text-[10px] font-medium text-secondary">{label}</p>
      <p className="mt-1.5 font-display text-xl leading-tight text-foreground">{value}</p>
    </div>
  );
}

function RisksTab({ run, onExplain }: { run: WorkflowRun; onExplain: (topic: string, prompt: string) => void }) {
  const risks = asArray(getOutput(run, "risks")?.risks);
  const threats = asArray(run.threat_model?.threat_inventory);

  if (!risks.length && !threats.length) {
    return <EmptyState title="No risk analysis" description="Re-run the pipeline to generate the risk register and threat model." />;
  }

  return (
    <Card
      title="Security register"
      description={`${risks.length} risk${risks.length === 1 ? "" : "s"} · ${threats.length} threat${threats.length === 1 ? "" : "s"} · sortable and filterable.`}
      action={
        <Button size="sm" variant="ghost" onClick={() => onExplain("Risks", "Explain the top risks")}>
          Explain
        </Button>
      }
    >
      <SecurityRegister risks={risks} threats={threats} />
    </Card>
  );
}

function ComplianceTab({
  project,
  run,
  onExplain,
}: {
  project: any;
  run: WorkflowRun;
  onExplain: (topic: string, prompt: string) => void;
}) {
  const frameworks = asArray(getOutput(run, "compliance")?.frameworks);
  if (!frameworks.length) {
    return <EmptyState title="No compliance findings" description="Re-run the pipeline to map this architecture to its compliance frameworks." />;
  }

  return (
    <Card
      title="Compliance coverage"
      description="Generated assessment mapped to SOC 2, ISO 27001, HIPAA, and any additional frameworks in scope."
      action={
        <Button size="sm" variant="ghost" onClick={() => onExplain("Compliance", "Explain this compliance finding")}>
          Explain
        </Button>
      }
    >
      <ComplianceReport frameworks={frameworks} scope={asArray<string>(project.frameworks)} />
    </Card>
  );
}

function CostTab({ run, onExplain }: { run: WorkflowRun; onExplain: (topic: string, prompt: string) => void }) {
  const breakdown = run.cost_breakdown && typeof run.cost_breakdown === "object" ? Object.values(run.cost_breakdown) : [];
  const hasBreakdown = breakdown.length > 0;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Fact label="Estimated monthly" value={run.estimated_monthly_cost != null ? `$${Math.round(run.estimated_monthly_cost).toLocaleString()}` : "—"} />
        <Fact label="Estimated annual" value={run.estimated_annual_cost != null ? `$${Math.round(run.estimated_annual_cost).toLocaleString()}` : "—"} />
        <Fact label="Providers modelled" value={hasBreakdown ? String(breakdown.length) : "—"} />
      </div>

      {hasBreakdown ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {breakdown.map((estimate: any, index) => (
            <Card
              key={`${estimate.provider}-${index}`}
              title={estimate.provider || "Cloud provider"}
              description={estimate.monthly_total != null ? `$${Math.round(estimate.monthly_total).toLocaleString()}/mo` : undefined}
              action={
                <Button size="sm" variant="ghost" onClick={() => onExplain("Cost Estimate", "Explain this cost estimate")}>
                  Explain
                </Button>
              }
            >
              {estimate.breakdown && (
                <dl className="space-y-2">
                  {Object.entries(estimate.breakdown).map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between text-sm">
                      <dt className="capitalize text-secondary">{key.replace(/_/g, " ")}</dt>
                      <dd className="font-medium tabular-nums text-foreground">${Math.round(Number(value) || 0).toLocaleString()}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {asArray<string>(estimate.optimization_opportunities).length > 0 && (
                <div className="mt-4 border-t border-border pt-4">
                  <h3 className="eyebrow mb-3">Optimizations</h3>
                  <StringList items={estimate.optimization_opportunities} />
                </div>
              )}
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState title="No cost breakdown" description="Re-run the pipeline to model infrastructure cost across providers." />
      )}
    </div>
  );
}

function DecisionsTab({ run, onExplain }: { run: WorkflowRun; onExplain: (topic: string, prompt: string) => void }) {
  const adrs = asArray(run.adrs);
  if (!adrs.length) {
    return <EmptyState title="No decision records" description="Re-run the pipeline to generate architecture decision records." />;
  }

  return (
    <div className="space-y-5">
      {adrs.map((adr, index) => (
        <Card
          key={`${adr.decision}-${index}`}
          title={adr.decision}
          description={adr.context}
          action={
            <Button size="sm" variant="ghost" onClick={() => onExplain("Architecture Decision", "Explain this decision")}>
              Explain
            </Button>
          }
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <h3 className="eyebrow mb-3">Alternatives considered</h3>
              <StringList items={adr.alternatives_considered} />
            </div>
            <div>
              <h3 className="eyebrow mb-3">Rejected alternatives</h3>
              <StringList items={adr.rejected_alternatives} emptyLabel="None recorded." />
            </div>
            <div>
              <h3 className="eyebrow mb-3">Pros</h3>
              <StringList items={adr.pros} />
            </div>
            <div>
              <h3 className="eyebrow mb-3">Cons</h3>
              <StringList items={adr.cons} />
            </div>
          </div>
          {adr.final_recommendation && (
            <div className="mt-4 border-l-2 border-primary bg-primary/[0.06] p-4">
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-primary">Final recommendation</p>
              <p className="mt-1 text-sm leading-relaxed text-foreground/90">{adr.final_recommendation}</p>
            </div>
          )}
        </Card>
      ))}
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
