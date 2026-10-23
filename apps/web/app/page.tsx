"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  FileStack,
  FolderRoot,
  Loader2,
  MessageSquare,
  PlusCircle,
  Send,
  Sparkles,
  Workflow,
  X,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Input, Textarea } from "@/components/ui";
import { fetchDashboard, fetchProjects } from "@/lib/api";
import { createProject } from "@/lib/api/projects";
import { startWorkflow } from "@/lib/api/workflows";
import { createDemoProject, getDemoScenarios, askAboutDemoScenario } from "@/lib/api/demo";
import type { DemoScenario } from "@/lib/api/demo";
import type { GuideResponse } from "@/lib/api/guide";
import { ProjectPresenceCard } from "@/components/project-presence-card";
import { PresentationMode } from "@/components/PresentationMode";
import { EmbedBadgeModal } from "@/components/EmbedBadgeModal";
import { useTheme } from "@/lib/theme-context";

export default function Home() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useTheme();
  const [showIntake, setShowIntake] = useState(false);
  const [isPresentationOpen, setIsPresentationOpen] = useState(false);
  const [isEmbedBadgeOpen, setIsEmbedBadgeOpen] = useState(false);
  const [guideScenario, setGuideScenario] = useState<DemoScenario | null>(null);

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
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const firstName = user.full_name?.split(" ")[0];

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-8 px-6 py-8 lg:px-10">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-secondary/70">
              Workspace
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {firstName ? `Welcome back, ${firstName}` : "Workspace overview"}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-secondary">
              Turn requirements into reviewed architecture, with risks, costs, and delivery evidence attached.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setShowIntake(true)}>
              <PlusCircle className="mr-2 h-4 w-4" />
              New project
            </Button>
            <Button variant="outline" onClick={() => setIsPresentationOpen(true)}>
              <Activity className="mr-2 h-4 w-4" />
              Presentation
            </Button>
            <Button variant="ghost" onClick={() => setIsEmbedBadgeOpen(true)}>
              <Sparkles className="mr-2 h-4 w-4" />
              Embed badges
            </Button>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Projects" value={dashboard?.total_projects ?? projects.length} icon={FolderRoot} />
          <StatCard label="Workflow runs" value={dashboard?.total_runs ?? 0} icon={Workflow} />
          <StatCard
            label="Average health"
            value={avgHealth != null ? `${avgHealth}` : "—"}
            suffix={avgHealth != null ? "/100" : undefined}
            icon={Activity}
          />
          <StatCard label="Artifacts" value={dashboard?.total_artifacts ?? 0} icon={FileStack} />
        </section>

        <div className="grid gap-6 lg:grid-cols-5">
          <section className="space-y-4 lg:col-span-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-foreground">Recent projects</h2>
                <p className="text-xs text-secondary">Pick up where your team left off.</p>
              </div>
              <Link
                href="/projects"
                className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                View all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {isLoading ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {[0, 1, 2, 3].map((index) => (
                  <div key={index} className="h-52 animate-pulse rounded-xl border border-border bg-surface" />
                ))}
              </div>
            ) : projects.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {projects.slice(0, 4).map((project) => (
                  <ProjectPresenceCard key={project.id} project={project} />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface px-6 py-12 text-center">
                <FolderRoot className="h-8 w-8 text-secondary/40" />
                <h3 className="mt-3 text-sm font-semibold text-foreground">No projects yet</h3>
                <p className="mt-1 max-w-sm text-sm text-secondary">
                  Start with a requirements brief, or launch one of the demo scenarios to see the full workflow.
                </p>
                <Button className="mt-4" onClick={() => setShowIntake(true)}>
                  <PlusCircle className="mr-2 h-4 w-4" />
                  Create your first project
                </Button>
              </div>
            )}
          </section>

          <section className="space-y-4 lg:col-span-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">Demo scenarios</h2>
              <p className="text-xs text-secondary">Pre-built examples with a guided explanation.</p>
            </div>

            <div className="divide-y divide-border/60 rounded-xl border border-border bg-surface">
              <DemoList
                onLaunch={(scenario) => createDemoMutation.mutate(scenario.id)}
                onExplain={(scenario) => setGuideScenario(scenario)}
                launchingId={createDemoMutation.isPending ? createDemoMutation.variables ?? undefined : undefined}
              />
            </div>
          </section>
        </div>
      </div>

      {showIntake && <IntakeWizard onClose={() => setShowIntake(false)} />}
      {guideScenario && <ScenarioGuide scenario={guideScenario} onClose={() => setGuideScenario(null)} />}

      <PresentationMode isOpen={isPresentationOpen} onClose={() => setIsPresentationOpen(false)} />
      <EmbedBadgeModal isOpen={isEmbedBadgeOpen} onClose={() => setIsEmbedBadgeOpen(false)} />
    </div>
  );
}

function StatCard({
  label,
  value,
  suffix,
  icon: Icon,
}: {
  label: string;
  value: number | string;
  suffix?: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-secondary">{label}</span>
        <Icon className="h-4 w-4 text-secondary/60" />
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">
        {value}
        {suffix && <span className="ml-0.5 text-xs font-normal text-secondary/60">{suffix}</span>}
      </p>
    </div>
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
      <div className="p-4">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      {scenarios.map((scenario) => (
        <div key={scenario.id} className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-foreground">{scenario.title}</h3>
                {scenario.show_first && <Badge tone="primary">Start here</Badge>}
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-secondary">
                {scenario.description}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => onLaunch(scenario)} disabled={launchingId === scenario.id}>
              {launchingId === scenario.id ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <ArrowRight className="mr-1.5 h-3.5 w-3.5" />
              )}
              Launch demo
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onExplain(scenario)}>
              <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
              Ask guide
            </Button>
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-background shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-secondary/70">Metis guide</p>
            <h2 className="mt-0.5 text-lg font-semibold text-foreground">{scenario.title}</h2>
            <p className="text-xs text-secondary">{scenario.subtitle}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-secondary transition-colors hover:bg-secondary/10 hover:text-foreground"
            aria-label="Close guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 custom-scrollbar">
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
                className="rounded-full border border-border bg-surface px-3 py-1.5 text-[11px] font-medium text-secondary transition-colors hover:border-primary/40 hover:text-foreground"
              >
                {preset}
              </button>
            ))}
          </div>

          <form
            className="space-y-2"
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
            <Button type="submit" size="sm" disabled={mutation.isPending}>
              {mutation.isPending ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-3.5 w-3.5" />
              )}
              Ask
            </Button>
          </form>

          {mutation.isError && (
            <p className="rounded-lg border border-red-500/25 bg-red-500/10 p-3 text-sm text-red-500">
              {(mutation.error as Error).message}
            </p>
          )}

          {response && (
            <div className="space-y-3 rounded-lg border border-border bg-surface p-4">
              <h3 className="text-sm font-semibold text-foreground">{response.title}</h3>
              <p className="text-sm leading-relaxed text-secondary">{response.answer}</p>
              {response.key_points.length > 0 && (
                <ul className="space-y-1.5">
                  {response.key_points.map((point) => (
                    <li key={point} className="flex gap-2 text-sm text-foreground/85">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary" />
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-background shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">New project</h2>
            <p className="text-xs text-secondary">Describe the problem; Metis runs the architecture workflow.</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-secondary transition-colors hover:bg-secondary/10 hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          className="space-y-4 px-5 py-5"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor="project-name" className="text-xs font-medium text-secondary">
              Project name
            </label>
            <Input
              id="project-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Global payments platform"
              className="text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="project-problem" className="text-xs font-medium text-secondary">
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

          <div className="space-y-1.5">
            <label htmlFor="project-frameworks" className="text-xs font-medium text-secondary">
              Frameworks
            </label>
            <Input
              id="project-frameworks"
              value={frameworks}
              onChange={(event) => setFrameworks(event.target.value)}
              placeholder="SOC2, PCI DSS, HIPAA"
              className="text-sm"
            />
            <p className="text-[11px] text-secondary/70">Comma-separated. Used to scope compliance analysis.</p>
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/25 bg-red-500/10 p-3 text-sm text-red-500">{error}</p>
          )}

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {mutation.isPending ? "Running workflow..." : "Create and run"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
