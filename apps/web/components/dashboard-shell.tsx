"use client";

import { useQuery } from "@tanstack/react-query";
import { startTransition, useDeferredValue, useMemo, useState } from "react";

import { fetchDashboard, fetchProjects } from "@/lib/api";
import { useMetisStore } from "@/lib/store";

import { ProjectCard } from "./project-card";
import { ProjectIntakeForm } from "./project-intake-form";
import { Badge, Input } from "./ui";

export function DashboardShell() {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const setSelectedProjectId = useMetisStore((state) => state.setSelectedProjectId);

  const dashboardQuery = useQuery({
    queryKey: ["dashboard"],
    queryFn: fetchDashboard,
  });

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });

  const filteredProjects = useMemo(() => {
    const items = projectsQuery.data ?? [];
    if (!deferredQuery.trim()) {
      return items;
    }
    const value = deferredQuery.toLowerCase();
    return items.filter(
      (project) =>
        project.name.toLowerCase().includes(value) ||
        project.description.toLowerCase().includes(value) ||
        project.source_text.toLowerCase().includes(value),
    );
  }, [deferredQuery, projectsQuery.data]);

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-8 px-6 py-8">
      <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="panel overflow-hidden p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="eyebrow">Local-First Solution Engineering</p>
              <h1 className="mt-3 max-w-3xl font-display text-5xl leading-none text-ink">
                Turn business requirements into architecture, risk, compliance, and delivery artifacts.
              </h1>
            </div>
            <Badge tone="warm">MVP Ready</Badge>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <MetricCard label="Projects" value={dashboardQuery.data?.total_projects ?? 0} accent="from-amber-200 to-orange-100" />
            <MetricCard label="Workflow Runs" value={dashboardQuery.data?.total_runs ?? 0} accent="from-sky-200 to-cyan-100" />
            <MetricCard label="Artifacts" value={dashboardQuery.data?.total_artifacts ?? 0} accent="from-lime-200 to-emerald-100" />
          </div>
        </div>

        <ProjectIntakeForm />
      </section>

      <section className="grid gap-6 lg:grid-cols-[0.72fr_1.28fr]">
        <div className="panel p-6">
          <p className="eyebrow">What Metis Delivers</p>
          <h2 className="section-title mt-3">One guided pipeline, six outcomes.</h2>
          <div className="mt-6 grid gap-3">
            {[
              "Requirement extraction",
              "Architecture design",
              "Risk assessment",
              "PCI DSS and SOC2 review",
              "Sprint planning",
              "DOCX, PDF, PPTX, SVG, PNG exports",
            ].map((item) => (
              <div key={item} className="rounded-2xl border border-ink/10 bg-white/70 px-4 py-4 text-sm">
                {item}
              </div>
            ))}
          </div>
        </div>

        <div className="panel p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="eyebrow">Projects</p>
              <h2 className="section-title mt-2">Existing briefs and generated work</h2>
            </div>
            <Input
              value={query}
              onChange={(event) => {
                const nextValue = event.target.value;
                startTransition(() => setQuery(nextValue));
              }}
              className="max-w-sm"
              placeholder="Search project name or brief..."
            />
          </div>

          <div className="mt-6 grid gap-4">
            {filteredProjects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onSelect={() => setSelectedProjectId(project.id)}
              />
            ))}
            {!projectsQuery.isLoading && filteredProjects.length === 0 && (
              <div className="rounded-3xl border border-dashed border-ink/15 bg-white/60 px-5 py-10 text-center text-sm text-slate-500">
                No projects yet. Submit a requirement brief to start the first run.
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

function MetricCard({ label, value, accent }: { label: string; value: number; accent: string }) {
  return (
    <div className={`rounded-[24px] bg-gradient-to-br ${accent} p-5`}>
      <p className="text-xs uppercase tracking-[0.22em] text-slate-600">{label}</p>
      <p className="mt-4 font-display text-4xl text-ink">{value}</p>
    </div>
  );
}
