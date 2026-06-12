"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { createWorkflowRun, fetchProject } from "@/lib/api";

import { Badge, Button, LinkButton } from "./ui";

export function ProjectDetailShell({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const projectQuery = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => fetchProject(projectId),
  });

  const runMutation = useMutation({
    mutationFn: () => createWorkflowRun(projectId),
    onSuccess: async (run) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
        queryClient.invalidateQueries({ queryKey: ["project", projectId] }),
      ]);
      router.push(`/projects/${projectId}?run=${run.id}`);
    },
  });

  const project = projectQuery.data;
  const latestRun = project?.workflow_runs[0];

  if (projectQuery.isLoading) {
    return <main className="mx-auto max-w-6xl px-6 py-10 text-sm text-slate-500">Loading project...</main>;
  }

  if (!project) {
    return <main className="mx-auto max-w-6xl px-6 py-10 text-sm text-red-700">Project not found.</main>;
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-12 px-8 py-16">
      <div className="flex flex-wrap items-end justify-between gap-8 border-b border-border/40 pb-12">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Badge tone="primary" className="px-2 py-0.5 text-[10px] font-bold">Review Mode</Badge>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-secondary/40">Workspace ID: {project.id.slice(0, 8)}</p>
          </div>
          <h1 className="text-6xl font-black tracking-tight text-foreground leading-none">{project.name}</h1>
        </div>
        <div className="flex items-center gap-4">
          <LinkButton href="/" className="rounded-xl px-6 py-3 border-border/40 text-sm font-bold">Back to Dashboard</LinkButton>
          <Button 
            onClick={() => runMutation.mutate()} 
            disabled={runMutation.isPending}
            className="rounded-xl px-8 py-4 text-base font-bold shadow-lg shadow-primary/20"
          >
            {runMutation.isPending ? "Starting Review..." : "Initiate Review"}
          </Button>
        </div>
      </div>

      {/* Architecture Visual Placeholder (Presence) */}
      <section className="relative h-[300px] rounded-[2.5rem] bg-secondary/5 border border-border/40 overflow-hidden flex items-center justify-center group">
        <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent opacity-50" />
        <div className="relative z-10 flex flex-col items-center gap-4 text-center">
          <div className="p-4 rounded-2xl bg-white dark:bg-white/[0.05] border border-border/40 shadow-xl group-hover:scale-105 transition-transform duration-500">
            <div className="flex gap-4 items-center">
              <div className="w-12 h-1 bg-primary/20 rounded-full" />
              <div className="w-12 h-1 bg-primary rounded-full" />
              <div className="w-12 h-1 bg-primary/20 rounded-full" />
            </div>
          </div>
          <p className="text-xs font-black uppercase tracking-[0.3em] text-secondary/40">Live Architecture Graph</p>
        </div>
        {/* Animated grid lines */}
        <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{ backgroundImage: 'linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
      </section>

      <section className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          {project.frameworks.map((framework) => (
            <Badge key={framework} tone="olive" className="rounded-lg px-3 py-1 text-[11px] font-bold">
              {framework}
            </Badge>
          ))}
        </div>

        <div className="grid gap-4 grid-cols-2 md:grid-cols-5">
          {[
            "Requirements",
            "Architecture",
            "Risk",
            "Compliance",
            "Planning",
          ].map((step, index) => (
            <div
              key={step}
              className="rounded-2xl border border-border/40 bg-white dark:bg-white/[0.02] p-5 shadow-sm hover:border-primary/40 transition-colors group"
            >
              <p className="text-[10px] uppercase tracking-[0.2em] text-secondary/40 font-black group-hover:text-primary transition-colors">Phase {index + 1}</p>
              <p className="mt-1 font-bold text-foreground text-base tracking-tight">{step}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
        <section className="space-y-4">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-secondary/50">Source Brief</h2>
          <div className="rounded-xl border border-border/40 bg-white dark:bg-white/[0.02] p-5 shadow-sm">
            <pre className="whitespace-pre-wrap text-sm text-secondary/80 font-medium leading-relaxed">
              {project.source_text}
            </pre>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-secondary/50">Latest Workflow Run</h2>
          {latestRun ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-4 rounded-xl border border-border/40 bg-white dark:bg-white/[0.02] shadow-sm">
                <Badge tone={latestRun.status === "completed" ? "olive" : "warm"} className="rounded-md">{latestRun.status.toUpperCase()}</Badge>
                <span className="text-sm text-secondary/70 font-medium">{latestRun.summary}</span>
              </div>

              <div className="space-y-3">
                {latestRun.agent_outputs.map((output) => (
                  <div key={output.id} className="rounded-xl border border-border/40 bg-white dark:bg-white/[0.02] p-4 shadow-sm">
                    <p className="text-[10px] uppercase tracking-wider text-secondary/40 font-bold">{output.agent_name}</p>
                    <div className="mt-2 max-h-[150px] overflow-y-auto custom-scrollbar">
                      <pre className="text-xs text-secondary/70 font-mono">
                        {JSON.stringify(output.json_output, null, 2)}
                      </pre>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-8 text-center rounded-xl border border-dashed border-border/40 text-secondary/40">
              <p className="text-sm font-medium">Run the workflow to generate solution artifacts.</p>
            </div>
          )}
        </section>
      </div>

      <section className="space-y-4 pt-8 border-t border-border/40">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-secondary/50">Artifact Center</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {latestRun && latestRun.artifacts.length > 0 ? (
            latestRun.artifacts.map((artifact) => (
              <a
                key={artifact.id}
                href={`${process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000"}${artifact.download_url}`}
                className="group rounded-xl border border-border/40 bg-white dark:bg-white/[0.02] p-5 shadow-sm transition hover:border-primary/40 hover:bg-white dark:hover:bg-white/[0.04]"
                target="_blank"
                rel="noreferrer"
              >
                <p className="text-[10px] uppercase tracking-wider text-secondary/40 font-bold">{artifact.artifact_type}</p>
                <p className="mt-2 font-semibold text-foreground group-hover:text-primary transition-colors">{artifact.file_name}</p>
                <p className="mt-1 text-[11px] text-secondary/50 font-medium">{artifact.content_type}</p>
              </a>
            ))
          ) : (
            <div className="col-span-full p-8 text-center rounded-xl border border-dashed border-border/40 text-secondary/40">
              <p className="text-sm font-medium">Artifacts will appear here after a successful run.</p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
