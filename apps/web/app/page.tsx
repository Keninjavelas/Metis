"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  ChevronRight,
  FileCheck2,
  FolderKanban,
  HeartPulse,
  Loader2,
  MessageSquare,
  Plus,
  Presentation,
  Send,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import { Input, Textarea } from "@/components/ui";
import { Reveal } from "@/components/editorial";
import { fetchDashboard, fetchProjects } from "@/lib/api";
import { fetchClient } from "@/lib/api/client";
import { createProject } from "@/lib/api/projects";
import { startWorkflow } from "@/lib/api/workflows";
import { createDemoProject, getDemoScenarios, askAboutDemoScenario } from "@/lib/api/demo";
import type { DemoScenario } from "@/lib/api/demo";
import type { GuideResponse } from "@/lib/api/guide";
import type { ProjectRead } from "@/lib/types";
import { EmbedBadgeModal } from "@/components/EmbedBadgeModal";
import { ENTERPRISE_ENGAGEMENT_PRESETS } from "@/components/project-intake-form";
import { useTheme } from "@/lib/theme-context";
import { cn } from "@/lib/utils";

const PresentationMode = dynamic(
  () => import("@/components/PresentationMode").then((mod) => mod.PresentationMode),
  { ssr: false }
);

const CAPABILITIES = [
  "Requirements",
  "Architecture",
  "Threat models",
  "Compliance maps",
  "Cost analysis",
  "Decision records",
  "Evidence packs",
];

export default function Home() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, authLoading } = useTheme();
  const [showIntake, setShowIntake] = useState(false);
  const [isPresentationOpen, setIsPresentationOpen] = useState(false);
  const [isEmbedBadgeOpen, setIsEmbedBadgeOpen] = useState(false);
  const [guideScenario, setGuideScenario] = useState<DemoScenario | null>(null);
  const [dateLabel, setDateLabel] = useState("");
  const [greeting, setGreeting] = useState("Welcome back");

  useEffect(() => {
    if (!authLoading && !user) router.replace("/login");
  }, [user, authLoading, router]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      setShowIntake(true);
      window.history.replaceState({}, "", "/");
    }
  }, []);

  useEffect(() => {
    const now = new Date();
    const hour = now.getHours();
    setGreeting(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
    setDateLabel(
      new Intl.DateTimeFormat(undefined, {
        weekday: "short",
        day: "2-digit",
        month: "short",
      }).format(now)
    );
  }, []);

  const dashboardQuery = useQuery({
    queryKey: ["dashboard"],
    queryFn: fetchDashboard,
    enabled: !!user,
  });

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
    enabled: !!user,
  });

  const { data: dashboard } = dashboardQuery;
  const { data: projects = [], isLoading, isError, refetch } = projectsQuery;

  const createDemoMutation = useMutation({
    mutationFn: (scenarioId: string) => createDemoProject(scenarioId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      const runId = data.workflow_runs?.[0]?.id;
      router.push(`/projects/${data.id}${runId ? `?run=${runId}` : ""}`);
    },
  });

  const avgHealth = useMemo(() => {
    const scored = projects
      .map((project) => project.workflow_runs?.[0]?.health_score)
      .filter((value): value is number => typeof value === "number");
    if (!scored.length) return null;
    return Math.round(scored.reduce((total, value) => total + value, 0) / scored.length);
  }, [projects]);

  if (!user) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  const firstName = user.full_name?.split(" ")[0];
  const totalRuns = dashboard?.total_runs ?? 0;
  const totalArtifacts = dashboard?.total_artifacts ?? 0;

  type Stat = {
    label: string;
    value: string | number;
    suffix?: string;
    detail: string;
    icon: LucideIcon;
    tone: string;
    progress?: number | null;
    badge?: string;
  };

  const stats: Stat[] = [
    {
      label: "Projects",
      value: dashboard?.total_projects ?? projects.length,
      detail: "Active workspaces",
      icon: FolderKanban,
      tone: "bg-primary/10 text-primary",
    },
    {
      label: "Workflow runs",
      value: totalRuns,
      detail: "Reviews executed",
      icon: Zap,
      tone: "bg-amber-500/10 text-amber-400",
    },
    {
      label: "Average health",
      value: avgHealth != null ? `${avgHealth}` : "—",
      suffix: avgHealth != null ? "/100" : undefined,
      detail: "Across latest runs",
      icon: HeartPulse,
      tone: "bg-accent/10 text-accent",
      progress: avgHealth,
      badge: avgHealth != null && avgHealth >= 80 ? "Healthy" : undefined,
    },
    {
      label: "Artifacts",
      value: totalArtifacts,
      detail: "Evidence produced",
      icon: FileCheck2,
      tone: "bg-violet-500/10 text-violet-400",
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-[1180px] px-5 py-8 lg:px-10 lg:py-10">
        <header className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-medium text-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
              Workspace
              <span className="text-border">/</span>
              <span className="uppercase tracking-[0.08em]">{dateLabel || "Today"}</span>
            </p>
            <h1 className="mt-3 font-display text-[clamp(2.2rem,4vw,3.2rem)] leading-[1.02] tracking-[-0.03em] text-foreground">
              {greeting}
              {firstName ? `, ${firstName}` : ""}
              <span className="text-primary">.</span>
            </h1>
            <p className="mt-2 max-w-[56ch] text-[14px] leading-relaxed text-secondary">
              Turn requirements into reviewed architecture — with risks, costs, and delivery
              evidence attached to every decision.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button className="btn btn-primary" onClick={() => setShowIntake(true)}>
              <Plus className="h-4 w-4" />
              New project
            </button>
            <button className="btn btn-secondary" onClick={() => setIsPresentationOpen(true)}>
              <Presentation className="h-4 w-4" />
              Present
            </button>
            <button
              className="btn btn-secondary h-11 w-11 p-0"
              onClick={() => setIsEmbedBadgeOpen(true)}
              aria-label="Embed badges"
              title="Embed badges"
            >
              <BadgeCheck className="h-4 w-4" />
            </button>
          </div>
        </header>

        {isError ? (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 text-[13px] text-foreground">
            <span>The workspace data did not load. The API may still be waking up.</span>
            <button
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-[11px] font-semibold"
              onClick={() => refetch()}
            >
              Try again
            </button>
          </div>
        ) : null}

        <section className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Workspace metrics">
          {stats.map((stat) => (
            <div key={stat.label} className="metric-card">
              <div className="flex items-start justify-between gap-3">
                <span className={cn("metric-icon", stat.tone)}>
                  <stat.icon className="h-4 w-4" strokeWidth={1.9} />
                </span>
                {stat.badge ? (
                  <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-semibold text-accent">
                    {stat.badge}
                  </span>
                ) : null}
              </div>
              <p className="mt-4 text-[12px] font-medium text-secondary">{stat.label}</p>
              <p className="stat-value mt-1.5 text-[34px] text-foreground lg:text-[38px]">
                {stat.value}
                {stat.suffix ? (
                  <span className="ml-0.5 font-body text-[12px] font-normal tracking-normal text-secondary">
                    {stat.suffix}
                  </span>
                ) : null}
              </p>
              {stat.progress != null ? (
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-border/70">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-700"
                    style={{ width: `${Math.max(4, Math.min(100, stat.progress))}%` }}
                  />
                </div>
              ) : (
                <p className="mt-3 text-[11px] text-secondary">{stat.detail}</p>
              )}
            </div>
          ))}
        </section>

        <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
          <Reveal className="min-w-0">
            <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
              <div className="flex flex-wrap items-end justify-between gap-3 px-5 pb-4 pt-5 sm:px-6">
                <div>
                  <h2 className="font-display text-[24px] leading-tight tracking-[-0.02em] text-foreground">
                    Recent projects
                  </h2>
                  <p className="mt-1 text-[12px] text-secondary">Pick up where the team left off.</p>
                </div>
                <Link
                  href="/projects"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[11px] font-semibold text-foreground transition-colors hover:border-foreground/20 hover:bg-surface-elevated"
                >
                  View all
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>

              {isLoading ? (
                <div className="divide-y divide-border border-t border-border">
                  {[0, 1, 2, 3].map((index) => (
                    <div key={index} className="flex items-center gap-4 px-5 py-4 sm:px-6">
                      <div className="h-9 w-9 animate-pulse rounded-xl bg-surface-elevated" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-1/3 animate-pulse rounded-full bg-surface-elevated" />
                        <div className="h-2.5 w-2/3 animate-pulse rounded-full bg-surface-elevated" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : projects.length > 0 ? (
                <div className="border-t border-border">
                  {projects.slice(0, 5).map((project) => (
                    <ProjectRow key={project.id} project={project} />
                  ))}
                </div>
              ) : (
                <div className="border-t border-border px-6 py-14 text-center">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <FolderKanban className="h-5 w-5" />
                  </span>
                  <p className="mt-4 font-display text-2xl text-foreground">No projects yet</p>
                  <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-secondary">
                    Start with a requirements brief, or launch a demo scenario to see the full
                    workflow end to end.
                  </p>
                  <button className="btn btn-primary mt-5" onClick={() => setShowIntake(true)}>
                    <Plus className="h-4 w-4" />
                    Create your first project
                  </button>
                </div>
              )}
            </section>

            <section className="mt-5 overflow-hidden rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-[20px] leading-tight tracking-[-0.02em] text-foreground">
                    Everything a review needs
                  </h2>
                  <p className="mt-1 text-[12px] text-secondary">
                    One brief in. A defensible architecture pack out.
                  </p>
                </div>
                <Link href="/docs" className="link-arrow text-[12px]">
                  Read the method
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {CAPABILITIES.map((capability) => (
                  <span key={capability} className="tag">
                    {capability}
                  </span>
                ))}
              </div>
            </section>
          </Reveal>

          <Reveal delay={0.06} className="min-w-0 space-y-5">
            <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
              <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5">
                <div>
                  <h2 className="font-display text-[24px] leading-tight tracking-[-0.02em] text-foreground">
                    Start from a demo
                  </h2>
                  <p className="mt-1 text-[12px] text-secondary">Pre-built, with a guide.</p>
                </div>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Sparkles className="h-4 w-4" />
                </span>
              </div>

              <DemoList
                onLaunch={(scenario) => createDemoMutation.mutate(scenario.id)}
                onExplain={(scenario) => setGuideScenario(scenario)}
                launchingId={
                  createDemoMutation.isPending ? createDemoMutation.variables ?? undefined : undefined
                }
                error={createDemoMutation.isError ? (createDemoMutation.error as Error).message : null}
              />
            </section>

            <section className="overflow-hidden rounded-2xl border border-border bg-surface p-5 shadow-card">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-secondary">
                The review loop
              </p>
              <ol className="mt-3 space-y-0">
                {[
                  "Requirements brief",
                  "Proposed architecture",
                  "Adversarial review",
                  "Evidence pack",
                ].map((step, index) => (
                  <li key={step} className="relative flex items-center gap-3 py-2">
                    {index < 3 ? (
                      <span
                        className="absolute left-[11px] top-[26px] h-[calc(100%-18px)] w-px bg-border"
                        aria-hidden
                      />
                    ) : null}
                    <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-surface font-mono text-[10px] text-secondary">
                      {index + 1}
                    </span>
                    <span className="text-[12.5px] text-foreground/85">{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          </Reveal>
        </div>

        <Reveal className="mt-6">
          <section className="hero-wash relative overflow-hidden rounded-2xl border border-border p-6 shadow-card sm:p-8">
            <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
                  The Metis principle
                </p>
                <p className="mt-3 font-display text-[clamp(1.5rem,2.6vw,2.1rem)] leading-[1.12] tracking-[-0.02em] text-foreground">
                  A design is not finished when it looks right. It is finished when it can be
                  defended.
                </p>
              </div>
              <Link
                href="/docs"
                className="inline-flex shrink-0 items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-[12px] font-semibold text-background transition-transform hover:-translate-y-0.5"
              >
                Explore the method
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>
        </Reveal>
      </div>

      {showIntake && <IntakeWizard onClose={() => setShowIntake(false)} />}
      {guideScenario && <ScenarioGuide scenario={guideScenario} onClose={() => setGuideScenario(null)} />}

      {isPresentationOpen && (
        <PresentationMode
          isOpen
          onClose={() => setIsPresentationOpen(false)}
          project={projects[0] || null}
        />
      )}
      <EmbedBadgeModal isOpen={isEmbedBadgeOpen} onClose={() => setIsEmbedBadgeOpen(false)} />
    </div>
  );
}

function relativeTime(value?: string | null): string {
  if (!value) return "No runs yet";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "No runs yet";
  const minutes = Math.round((Date.now() - then) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function healthTone(value?: number | null) {
  if (value == null) return "bg-border/60 text-secondary";
  if (value >= 80) return "bg-accent/10 text-accent";
  if (value >= 60) return "bg-amber-500/10 text-amber-400";
  return "bg-primary/10 text-primary";
}

function ProjectRow({ project }: { project: ProjectRead }) {
  const latestRun = project.workflow_runs?.[0];
  const updatedAt = latestRun?.completed_at ?? latestRun?.started_at ?? project.created_at;
  const href = `/projects/${project.id}${latestRun ? `?run=${latestRun.id}` : ""}`;
  const initial = project.name.trim().charAt(0).toUpperCase();

  return (
    <Link
      href={href}
      className="group flex items-center gap-3 border-b border-border px-5 py-3.5 transition-colors last:border-b-0 hover:bg-surface-elevated sm:gap-4 sm:px-6"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-gradient-to-br from-surface-elevated to-primary/[0.08] font-display text-[15px] text-foreground">
        {initial}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="truncate text-[13.5px] font-semibold leading-tight text-foreground transition-colors group-hover:text-primary">
            {project.name}
          </h3>
          {project.is_demo ? (
            <span className="hidden rounded-full bg-primary/[0.08] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-primary sm:inline">
              Demo
            </span>
          ) : null}
        </div>
        <div className="mt-1 flex items-center gap-2 text-[11px] text-secondary">
          <span className="truncate">
            {project.description || project.source_text || "No description provided."}
          </span>
          <span className="hidden shrink-0 text-border sm:inline">•</span>
          <span className="hidden shrink-0 sm:inline">{relativeTime(updatedAt)}</span>
        </div>
      </div>

      <span
        className={cn(
          "hidden shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold sm:inline-flex",
          healthTone(latestRun?.health_score),
        )}
      >
        <HeartPulse className="h-3 w-3" />
        {latestRun?.health_score ?? "—"}
      </span>

      <ChevronRight className="h-4 w-4 shrink-0 text-secondary/35 transition-all group-hover:translate-x-0.5 group-hover:text-foreground" />
    </Link>
  );
}

function DemoList({
  onLaunch,
  onExplain,
  launchingId,
  error,
}: {
  onLaunch: (scenario: DemoScenario) => void;
  onExplain: (scenario: DemoScenario) => void;
  launchingId?: string;
  error?: string | null;
}) {
  const { data: scenarios = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["demo-scenarios"],
    queryFn: getDemoScenarios,
  });

  if (isLoading) {
    return (
      <div className="space-y-2 px-3 pb-3">
        {[0, 1, 2].map((index) => (
          <div key={index} className="space-y-2 rounded-xl border border-border p-3.5">
            <div className="h-3.5 w-2/3 animate-pulse rounded-full bg-surface-elevated" />
            <div className="h-2.5 w-full animate-pulse rounded-full bg-surface-elevated" />
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-4 mb-4 rounded-xl border border-border bg-surface px-4 py-3 text-[12px] text-secondary">
        Demo scenarios did not load.{" "}
        <button onClick={() => refetch()} className="font-semibold text-primary">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2 px-3 pb-3">
      {scenarios.map((scenario, index) => {
        const launching = launchingId === scenario.id;
        return (
          <div
            key={scenario.id}
            className="group rounded-xl border border-border bg-surface-elevated p-3.5 transition-colors hover:border-foreground/15"
          >
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] font-mono text-[10px] font-medium text-primary">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[12.5px] font-semibold leading-snug text-foreground">
                    {scenario.title}
                  </h3>
                  {scenario.show_first ? (
                    <span className="shrink-0 rounded-full bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-accent">
                      Start here
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-secondary">
                  {scenario.description}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <button
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-[10.5px] font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-50"
                    onClick={() => onLaunch(scenario)}
                    disabled={Boolean(launchingId)}
                  >
                    {launching ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin text-primary" />
                        Waking…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3 w-3 text-primary" />
                        Launch
                      </>
                    )}
                  </button>
                  <button
                    className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-medium text-secondary transition-colors hover:text-foreground"
                    onClick={() => onExplain(scenario)}
                  >
                    <MessageSquare className="h-3 w-3" />
                    Ask guide
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
      {error ? (
        <p className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-[11px] text-foreground">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function ScenarioGuide({ scenario, onClose }: { scenario: DemoScenario; onClose: () => void }) {
  const [question, setQuestion] = useState("Explain this demo scenario");
  const [response, setResponse] = useState<GuideResponse | null>(null);
  const mutation = useMutation({
    mutationFn: (value: string) => askAboutDemoScenario(scenario.id, value),
    onSuccess: setResponse,
  });

  const ask = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    mutation.mutate(trimmed);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Metis guide — ${scenario.title}`}
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-float"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
              Metis guide
            </span>
            <h2 className="mt-1.5 font-display text-2xl leading-tight text-foreground">
              {scenario.title}
            </h2>
            <p className="mt-1 text-xs text-secondary">{scenario.subtitle}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-secondary transition-colors hover:bg-surface hover:text-foreground"
            aria-label="Close guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 custom-scrollbar">
          <div className="flex flex-wrap gap-2">
            {[
              "Explain this demo scenario",
              "Which risks matter most?",
              "Which compliance requirements shape this design?",
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => ask(preset)}
                className="tag transition-colors hover:border-primary/40 hover:text-foreground"
              >
                {preset}
              </button>
            ))}
          </div>

          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              ask(question);
            }}
          >
            <Textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask about this scenario"
              className="min-h-[84px] resize-none text-sm"
            />
            <button type="submit" className="btn btn-primary" disabled={mutation.isPending}>
              {mutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Ask
            </button>
          </form>

          {mutation.isError && (
            <p className="rounded-xl border border-primary/25 bg-primary/[0.05] px-4 py-3 text-sm text-foreground">
              {(mutation.error as Error).message}
            </p>
          )}

          {response && (
            <div className="space-y-3 rounded-xl border border-border bg-surface p-5">
              <h3 className="font-display text-xl leading-tight text-foreground">{response.title}</h3>
              <p className="text-sm leading-relaxed text-secondary">{response.answer}</p>
              {response.key_points.length > 0 && (
                <ul className="space-y-2">
                  {response.key_points.map((point) => (
                    <li key={point} className="flex gap-3 text-sm leading-relaxed text-foreground/85">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                      {point}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function IntakeWizard({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [name, setName] = useState("");
  const [problem, setProblem] = useState("");
  const [targetCloud, setTargetCloud] = useState<"AWS" | "GCP" | "Azure">("AWS");
  const [frameworks, setFrameworks] = useState("SOC2");
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [refining, setRefining] = useState(false);
  const [refineNote, setRefineNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (preset: (typeof ENTERPRISE_ENGAGEMENT_PRESETS)[number]) => {
    setSelectedPresetId(preset.id);
    setName(preset.projectName);
    setTargetCloud(preset.targetCloud);
    setProblem(preset.brief);
    setFrameworks(preset.frameworks);
    setRefineNote(null);
    setError(null);
  };

  const handleRefineBrief = async () => {
    if (!problem.trim()) return;
    setRefining(true);
    setRefineNote(null);
    try {
      const res = await fetchClient("/projects/refine-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: problem }),
      });
      if (res?.refined_summary) setProblem(res.refined_summary);
      if (Array.isArray(res?.hard_constraints) && res.hard_constraints.length > 0) {
        setFrameworks(res.hard_constraints.join(", "));
      }
      setRefineNote(
        `Refined (${Math.round((res?.compression_ratio ?? 1) * 100)}% length · ${(res?.hard_constraints || []).length} extracted constraints)`,
      );
    } catch {
      setRefineNote("Could not refine brief — check API connection.");
    } finally {
      setRefining(false);
    }
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      const trimmedBrief = problem.trim();
      const hasCloudMention = new RegExp(`\\b${targetCloud}\\b`, "i").test(trimmedBrief);
      formData.append("name", name.trim());
      formData.append(
        "requirements_text",
        hasCloudMention ? trimmedBrief : `${trimmedBrief}\nTarget Cloud Provider: ${targetCloud}.`,
      );
      formData.append("frameworks", frameworks);
      const project = await createProject(formData);
      const run = await startWorkflow(project.id);
      return { project, run };
    },
    onSuccess: ({ project, run }) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.push(`/projects/${project.id}?run=${run.id}`);
      onClose();
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  const submit = () => {
    if (!name.trim() || !problem.trim()) {
      setError("Give the project a name and a requirements brief.");
      return;
    }
    setError(null);
    mutation.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="New project"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-background shadow-float"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
              New engagement
            </span>
            <h2 className="mt-1.5 font-display text-2xl leading-tight text-foreground">New project</h2>
            <p className="mt-1 text-xs leading-relaxed text-secondary">
              Describe the problem; Metis runs the architecture workflow.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-secondary transition-colors hover:bg-surface hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          className="space-y-5 px-6 py-6"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
              Quick-Start Firm Engagements
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {ENTERPRISE_ENGAGEMENT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={cn(
                    "rounded-xl border px-3 py-2.5 text-left transition-colors",
                    selectedPresetId === preset.id
                      ? "border-primary bg-primary/[0.07]"
                      : "border-border bg-surface hover:border-primary/40"
                  )}
                >
                  <p className="text-[11px] font-semibold leading-snug text-foreground">{preset.label}</p>
                  <p className="mt-1 font-mono text-[9.5px] text-secondary">{preset.frameworks}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="project-name" className="field-label">
                Project name
              </label>
              <Input
                id="project-name"
                value={name}
                onChange={(event) => {
                  setSelectedPresetId(null);
                  setName(event.target.value);
                }}
                placeholder="Global payments platform"
                className="h-11 text-sm"
              />
            </div>
            <div>
              <label className="field-label">Target cloud</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(["AWS", "GCP", "Azure"] as const).map((cloud) => (
                  <button
                    key={cloud}
                    type="button"
                    onClick={() => {
                      setSelectedPresetId(null);
                      setTargetCloud(cloud);
                    }}
                    className={cn(
                      "h-11 rounded-xl border font-mono text-[11px] font-semibold transition-colors",
                      targetCloud === cloud
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-surface text-secondary hover:border-primary/40"
                    )}
                  >
                    {cloud}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="project-problem" className="field-label">
                Requirements brief
              </label>
              <button
                type="button"
                disabled={refining || !problem.trim()}
                onClick={handleRefineBrief}
                className="text-[11px] font-semibold text-primary hover:underline disabled:opacity-50"
              >
                {refining ? "Refining..." : "Refine Brief (Tier-0)"}
              </button>
            </div>
            {refineNote && (
              <p className="mt-1 text-[11px] font-medium text-accent">{refineNote}</p>
            )}
            <Textarea
              id="project-problem"
              value={problem}
              onChange={(event) => setProblem(event.target.value)}
              placeholder="Business goals, constraints, scale, and compliance needs."
              className="mt-1 min-h-[140px] resize-none text-sm"
            />
          </div>

          <div>
            <label htmlFor="project-frameworks" className="field-label">
              Frameworks
            </label>
            <Input
              id="project-frameworks"
              value={frameworks}
              onChange={(event) => setFrameworks(event.target.value)}
              placeholder="SOC2, PCI DSS, HIPAA"
              className="h-11 text-sm"
            />
            <p className="mt-2 text-[11px] text-secondary">
              Comma-separated · scopes the compliance analysis
            </p>
          </div>

          {error && (
            <p className="rounded-xl border border-primary/25 bg-primary/[0.05] px-4 py-3 text-sm text-foreground">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-4 border-t border-border pt-5">
            <span className="hidden text-[11px] text-secondary sm:block">
              Runs immediately after creation
            </span>
            <div className="flex gap-2">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={mutation.isPending}>
                {mutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {mutation.isPending ? "Running workflow…" : "Create and run"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
