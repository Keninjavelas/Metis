"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { createWorkflowRun, fetchProject } from "@/lib/api";

import { Badge, Button, LinkButton } from "./ui";

export function ProjectDetailShell({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const projectQuery = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => fetchProject(projectId),
  });

  const runMutation = useMutation({
    mutationFn: () => createWorkflowRun(projectId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
        queryClient.invalidateQueries({ queryKey: ["project", projectId] }),
      ]);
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
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">Project Workspace</p>
          <h1 className="mt-2 font-display text-5xl">{project.name}</h1>
          <p className="mt-3 max-w-3xl text-sm text-slate-600">{project.description || project.source_text}</p>
        </div>
        <div className="flex items-center gap-3">
          <LinkButton href="/">Back to Dashboard</LinkButton>
          <Button onClick={() => runMutation.mutate()} disabled={runMutation.isPending}>
            {runMutation.isPending ? "Running workflow..." : "Run Workflow"}
          </Button>
        </div>
      </div>

      <section className="panel p-6">
        <div className="flex flex-wrap items-center gap-2">
          {project.frameworks.map((framework) => (
            <Badge key={framework} tone="olive">
              {framework}
            </Badge>
          ))}
          {project.source_filename && <Badge tone="warm">{project.source_filename}</Badge>}
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-5">
          {[
            "Requirements",
            "Architecture",
            "Risk",
            "Compliance",
            "Planning",
          ].map((step, index) => (
            <div
              key={step}
              className="rounded-[22px] border border-ink/10 bg-white/70 p-4"
            >
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Step {index + 1}</p>
              <p className="mt-3 font-semibold text-ink">{step}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="panel p-6">
          <p className="eyebrow">Source Brief</p>
          <pre className="mt-4 whitespace-pre-wrap rounded-[24px] bg-ink px-5 py-5 text-sm text-slate-100">
            {project.source_text}
          </pre>
        </div>

        <div className="panel p-6">
          <p className="eyebrow">Latest Workflow Run</p>
          {latestRun ? (
            <div className="mt-4 space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <Badge tone={latestRun.status === "completed" ? "olive" : "warm"}>{latestRun.status}</Badge>
                <span className="text-sm text-slate-500">{latestRun.summary}</span>
              </div>

              <div className="grid gap-4">
                {latestRun.agent_outputs.map((output) => (
                  <div key={output.id} className="rounded-[22px] border border-ink/10 bg-white/70 p-4">
                    <p className="text-xs uppercase tracking-[0.22em] text-slate-500">{output.agent_name}</p>
                    <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs text-slate-700">
                      {JSON.stringify(output.json_output, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">Run the workflow to generate the first artifact set.</p>
          )}
        </div>
      </section>

      <section className="panel p-6">
        <p className="eyebrow">Artifact Center</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {latestRun && latestRun.artifacts.length > 0 ? (
            latestRun.artifacts.map((artifact) => (
              <a
                key={artifact.id}
                href={`${process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000"}${artifact.download_url}`}
                className="rounded-[22px] border border-ink/10 bg-white/75 p-5 transition hover:-translate-y-0.5 hover:bg-white"
                target="_blank"
                rel="noreferrer"
              >
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">{artifact.artifact_type}</p>
                <p className="mt-3 font-semibold text-ink">{artifact.file_name}</p>
                <p className="mt-2 text-sm text-slate-500">{artifact.content_type}</p>
              </a>
            ))
          ) : (
            <p className="text-sm text-slate-500">Artifacts appear here after a completed run.</p>
          )}
        </div>
      </section>
    </main>
  );
}
