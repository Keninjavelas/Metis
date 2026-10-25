"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpRight,
  BadgeCheck,
  Loader2,
  MessageSquare,
  Plus,
  Presentation,
  Send,
  X,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Input, Textarea } from "@/components/ui";
import { HealthSeal, Marquee, Reveal, SectionHeading } from "@/components/editorial";
import { fetchDashboard, fetchProjects } from "@/lib/api";
import { createProject } from "@/lib/api/projects";
import { startWorkflow } from "@/lib/api/workflows";
import { createDemoProject, getDemoScenarios, askAboutDemoScenario } from "@/lib/api/demo";
import type { DemoScenario } from "@/lib/api/demo";
import type { GuideResponse } from "@/lib/api/guide";
import type { ProjectRead } from "@/lib/types";
import { PresentationMode } from "@/components/PresentationMode";
import { EmbedBadgeModal } from "@/components/EmbedBadgeModal";
import { useTheme } from "@/lib/theme-context";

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
  const { user } = useTheme();
  const [showIntake, setShowIntake] = useState(false);
  const [isPresentationOpen, setIsPresentationOpen] = useState(false);
  const [isEmbedBadgeOpen, setIsEmbedBadgeOpen] = useState(false);
  const [guideScenario, setGuideScenario] = useState<DemoScenario | null>(null);
  const [dateLabel, setDateLabel] = useState("");

  useEffect(() => {
    if (!user) router.replace("/login");
  }, [user, router]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      setShowIntake(true);
      window.history.replaceState({}, "", "/");
    }
  }, []);

  useEffect(() => {
    setDateLabel(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Singapore",
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
        .format(new Date())
        .toUpperCase()
    );
  }, []);

  const { data: dashboard } = useQuery({
    queryKey: ["dashboard"],
    queryFn: fetchDashboard,
    enabled: !!user,
  });

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
    enabled: !!user,
  });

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

  const stats = [
    {
      index: "01",
      label: "Projects",
      value: dashboard?.total_projects ?? projects.length,
      detail: "Active workspaces",
    },
    {
      index: "02",
      label: "Workflow runs",
      value: dashboard?.total_runs ?? 0,
      detail: "Reviews executed",
    },
    {
      index: "03",
      label: "Average health",
      value: avgHealth != null ? `${avgHealth}` : "—",
      suffix: avgHealth != null ? "/100" : undefined,
      detail: "Across latest runs",
    },
    {
      index: "04",
      label: "Artifacts",
      value: dashboard?.total_artifacts ?? 0,
      detail: "Evidence produced",
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl px-5 py-10 lg:px-10 lg:py-14">
        {/* Hero */}
        <section className="grid gap-10 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <div className="flex items-center gap-3 border-b border-border pb-3">
              <span className="font-mono text-2xs tracking-[0.16em] text-primary">00</span>
              <span className="h-px w-8 bg-border" aria-hidden />
              <span className="eyebrow">Workspace overview</span>
              <span className="ml-auto hidden font-mono text-[8px] uppercase tracking-[0.2em] text-secondary/70 sm:block">
                {dateLabel || "—"} · Singapore
              </span>
            </div>

            <h1 className="mt-8 font-display text-[clamp(2.75rem,5.4vw,5rem)] leading-[0.92] tracking-[-0.04em] text-foreground">
              {firstName ? (
                <>
                  Good to see you,
                  <br />
                  <em className="text-primary">{firstName}.</em>
                </>
              ) : (
                <>
                  Design the system,
                  <br />
                  <em className="text-primary">ship the evidence.</em>
                </>
              )}
            </h1>

            <p className="lede mt-5">
              Turn requirements into reviewed architecture — with risks, costs, and
              delivery evidence attached to every decision.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-2">
              <button className="btn btn-primary" onClick={() => setShowIntake(true)}>
                <Plus className="h-3.5 w-3.5" />
                New project
              </button>
              <button className="btn btn-secondary" onClick={() => setIsPresentationOpen(true)}>
                <Presentation className="h-3.5 w-3.5" />
                Presentation mode
              </button>
              <button className="btn btn-ghost" onClick={() => setIsEmbedBadgeOpen(true)}>
                <BadgeCheck className="h-3.5 w-3.5" />
                Embed badges
              </button>
            </div>
          </div>

          <div className="hidden border border-border p-6 lg:block">
            <HealthSeal value={avgHealth} size={178} />
            <p className="mt-4 text-center font-mono text-[8px] uppercase tracking-[0.2em] text-secondary">
              Workspace average
            </p>
          </div>
        </section>

        <Marquee items={CAPABILITIES} className="mt-12" />

        {/* Ledger */}
        <section className="mt-10 grid grid-cols-2 border-l border-t border-border lg:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="border-b border-r border-border p-5 lg:p-6">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-2xs uppercase tracking-[0.16em] text-secondary">
                  {stat.label}
                </span>
                <span className="font-mono text-[8px] text-secondary/50">{stat.index}</span>
              </div>
              <p className="stat-value mt-5 text-4xl text-foreground lg:text-5xl">
                {stat.value}
                {stat.suffix ? (
                  <span className="ml-1 font-body text-[11px] font-normal tracking-normal text-secondary/60">
                    {stat.suffix}
                  </span>
                ) : null}
              </p>
              <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.14em] text-secondary/60">
                {stat.detail}
              </p>
            </div>
          ))}
        </section>

        {/* Projects + demos */}
        <div className="mt-14 grid gap-14 lg:grid-cols-[1.6fr_1fr]">
          <Reveal className="min-w-0">
            <SectionHeading
              index="01"
              title="Recent projects"
              meta="Pick up where the team left off"
              action={
                <Link href="/projects" className="link-arrow">
                  View all
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              }
            />

            {isLoading ? (
              <div>
                {[0, 1, 2, 3].map((index) => (
                  <div key={index} className="flex gap-6 border-b border-border py-6">
                    <div className="h-3 w-5 animate-pulse bg-border" />
                    <div className="flex-1 space-y-3">
                      <div className="h-6 w-1/2 animate-pulse bg-surface" />
                      <div className="h-3 w-4/5 animate-pulse bg-surface" />
                    </div>
                  </div>
                ))}
              </div>
            ) : projects.length > 0 ? (
              <div>
                {projects.slice(0, 5).map((project, index) => (
                  <ProjectRow key={project.id} project={project} index={index + 1} />
                ))}
              </div>
            ) : (
              <div className="border-b border-border py-14 text-center">
                <p className="font-display text-3xl text-foreground">No projects yet.</p>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-secondary">
                  Start with a requirements brief, or launch a demo scenario to see the
                  full workflow end to end.
                </p>
                <button className="btn btn-primary mt-6" onClick={() => setShowIntake(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  Create your first project
                </button>
              </div>
            )}
          </Reveal>

          <Reveal delay={0.08}>
            <SectionHeading index="02" title="Demo scenarios" meta="Pre-built, with a guide" />

            <div>
              <DemoList
                onLaunch={(scenario) => createDemoMutation.mutate(scenario.id)}
                onExplain={(scenario) => setGuideScenario(scenario)}
                launchingId={
                  createDemoMutation.isPending ? createDemoMutation.variables ?? undefined : undefined
                }
              />
            </div>

            <div className="mt-8 border border-border p-5">
              <p className="eyebrow">The review loop</p>
              <ol className="mt-4 space-y-3">
                {[
                  "Requirements brief",
                  "Proposed architecture",
                  "Adversarial review",
                  "Evidence pack",
                ].map((step, index) => (
                  <li key={step} className="flex items-baseline gap-3">
                    <span className="font-mono text-[9px] text-primary">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="h-px flex-1 bg-border" aria-hidden />
                    <span className="font-body text-xs text-secondary">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </Reveal>
        </div>

        {/* Closing statement */}
        <Reveal className="mt-16">
          <section className="ink-invert relative overflow-hidden p-8 sm:p-12">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-[0.08]"
              style={{
                backgroundImage:
                  "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
                backgroundSize: "64px 64px",
              }}
            />
            <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <p className="eyebrow">The Metis principle</p>
                <p className="mt-4 font-display text-3xl leading-[1.05] tracking-[-0.02em] text-background sm:text-4xl">
                  A design is not finished when it looks right. It is finished when it
                  can be defended.
                </p>
              </div>
              <Link href="/docs" className="link-arrow shrink-0 text-background">
                Read the method
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>
        </Reveal>
      </div>

      {showIntake && <IntakeWizard onClose={() => setShowIntake(false)} />}
      {guideScenario && <ScenarioGuide scenario={guideScenario} onClose={() => setGuideScenario(null)} />}

      <PresentationMode isOpen={isPresentationOpen} onClose={() => setIsPresentationOpen(false)} />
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

function ProjectRow({ project, index }: { project: ProjectRead; index: number }) {
  const latestRun = project.workflow_runs?.[0];
  const updatedAt = latestRun?.completed_at ?? latestRun?.started_at ?? project.created_at;
  const href = `/projects/${project.id}${latestRun ? `?run=${latestRun.id}` : ""}`;

  return (
    <Link
      href={href}
      className="group grid grid-cols-[1.5rem_1fr_auto] items-start gap-4 border-b border-border py-5 transition-colors hover:bg-surface/40 sm:grid-cols-[2rem_1fr_4rem_4rem_1rem] sm:items-center sm:gap-6"
    >
      <span className="pt-1 font-mono text-[9px] tracking-[0.14em] text-secondary/50 sm:pt-0">
        {String(index).padStart(2, "0")}
      </span>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate font-display text-xl leading-tight text-foreground transition-colors group-hover:text-primary sm:text-2xl">
            {project.name}
          </h3>
          {project.is_demo && <span className="tag">Demo</span>}
        </div>
        <p className="mt-1 line-clamp-1 text-xs leading-relaxed text-secondary">
          {project.description || project.source_text || "No description provided."}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          {project.frameworks.slice(0, 3).map((framework) => (
            <span
              key={framework}
              className="font-mono text-[8px] uppercase tracking-[0.14em] text-secondary/70"
            >
              {framework}
            </span>
          ))}
          <span className="h-1 w-1 rounded-full bg-border" aria-hidden />
          <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-secondary/60">
            {relativeTime(updatedAt)}
          </span>
        </div>
      </div>

      <div className="hidden text-right sm:block">
        <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-secondary/50">Health</p>
        <p className="stat-value mt-1 text-2xl text-foreground">{latestRun?.health_score ?? "—"}</p>
      </div>
      <div className="hidden text-right sm:block">
        <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-secondary/50">Security</p>
        <p className="stat-value mt-1 text-2xl text-foreground">{latestRun?.security_score ?? "—"}</p>
      </div>

      <ArrowUpRight className="h-4 w-4 justify-self-end text-secondary/40 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
    </Link>
  );
}

function DemoList({
  onLaunch,
  onExplain,
  launchingId,
}: {
  onLaunch: (scenario: DemoScenario) => void;
  onExplain: (scenario: DemoScenario) => void;
  launchingId?: string;
}) {
  const { data: scenarios = [], isLoading } = useQuery({
    queryKey: ["demo-scenarios"],
    queryFn: getDemoScenarios,
  });

  if (isLoading) {
    return (
      <div className="space-y-4 border-b border-border py-5">
        {[0, 1, 2].map((index) => (
          <div key={index} className="space-y-2">
            <div className="h-4 w-2/3 animate-pulse bg-surface" />
            <div className="h-3 w-full animate-pulse bg-surface" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      {scenarios.map((scenario, index) => (
        <div key={scenario.id} className="border-b border-border py-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[8px] tracking-[0.14em] text-secondary/50">
                  D{String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="font-display text-lg leading-tight text-foreground">
                  {scenario.title}
                </h3>
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-secondary">
                {scenario.description}
              </p>
            </div>
            {scenario.show_first && <span className="tag tag-accent shrink-0">Start here</span>}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 pl-7">
            <button
              className="link-arrow disabled:opacity-40"
              onClick={() => onLaunch(scenario)}
              disabled={launchingId === scenario.id}
            >
              {launchingId === scenario.id ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <ArrowUpRight className="h-3 w-3" />
              )}
              Launch demo
            </button>
            <button
              className="font-mono text-2xs uppercase tracking-[0.14em] text-secondary transition-colors hover:text-foreground"
              onClick={() => onExplain(scenario)}
            >
              Ask guide
            </button>
          </div>
        </div>
      ))}
    </>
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Metis guide — ${scenario.title}`}
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden border border-border bg-background"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
          <div>
            <span className="eyebrow">Metis guide — 01</span>
            <h2 className="mt-2 font-display text-2xl leading-tight text-foreground">
              {scenario.title}
            </h2>
            <p className="mt-1 text-xs text-secondary">{scenario.subtitle}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-secondary transition-colors hover:text-foreground"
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
                className="tag transition-colors hover:border-primary/50 hover:text-foreground"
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
            <p className="border-l-2 border-primary bg-primary/[0.06] px-4 py-3 text-sm text-foreground">
              {(mutation.error as Error).message}
            </p>
          )}

          {response && (
            <div className="space-y-3 border border-border bg-surface/60 p-5">
              <h3 className="font-display text-xl leading-tight text-foreground">{response.title}</h3>
              <p className="text-sm leading-relaxed text-secondary">{response.answer}</p>
              {response.key_points.length > 0 && (
                <ul className="space-y-2">
                  {response.key_points.map((point) => (
                    <li key={point} className="flex gap-3 text-sm leading-relaxed text-foreground/85">
                      <span className="mt-2 h-1 w-1 shrink-0 bg-primary" aria-hidden />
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
  const [frameworks, setFrameworks] = useState("SOC2");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("requirements_text", problem.trim());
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="New project"
        className="w-full max-w-xl overflow-hidden border border-border bg-background"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
          <div>
            <span className="eyebrow">New engagement — 01</span>
            <h2 className="mt-2 font-display text-2xl leading-tight text-foreground">New project</h2>
            <p className="mt-1 text-xs leading-relaxed text-secondary">
              Describe the problem; Metis runs the architecture workflow.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-secondary transition-colors hover:text-foreground"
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
          <div>
            <label htmlFor="project-name" className="field-label">
              Project name
            </label>
            <Input
              id="project-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Global payments platform"
              className="h-11 text-sm"
            />
          </div>

          <div>
            <label htmlFor="project-problem" className="field-label">
              Requirements brief
            </label>
            <Textarea
              id="project-problem"
              value={problem}
              onChange={(event) => setProblem(event.target.value)}
              placeholder="Business goals, constraints, scale, and compliance needs."
              className="min-h-[140px] resize-none text-sm"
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
            <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.12em] text-secondary/60">
              Comma-separated · scopes the compliance analysis
            </p>
          </div>

          {error && (
            <p className="border-l-2 border-primary bg-primary/[0.06] px-4 py-3 text-sm text-foreground">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-4 border-t border-border pt-5">
            <span className="hidden font-mono text-[8px] uppercase tracking-[0.14em] text-secondary/50 sm:block">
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
