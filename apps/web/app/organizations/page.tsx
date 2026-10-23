"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Building2, Users, FolderRoot, FileStack, Workflow, Loader2, ArrowUpRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui";
import { fetchOrganization } from "@/lib/api/organizations";
import { fetchProjects } from "@/lib/api";
import { cn } from "@/lib/utils";

function scoreColor(value?: number | null) {
  if (value == null) return "text-secondary";
  if (value >= 80) return "text-green-500";
  if (value >= 60) return "text-amber-500";
  return "text-red-500";
}

export default function OrganizationsPage() {
  const { data: organization, isLoading: isOrgLoading } = useQuery({
    queryKey: ["organization"],
    queryFn: fetchOrganization,
  });

  const { data: projects = [], isLoading: isProjectsLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });

  const isLoading = isOrgLoading || isProjectsLoading;

  const runs = projects.flatMap((project) => project.workflow_runs ?? []);
  const artifactCount = runs.reduce((total, run) => total + (run.artifacts?.length ?? 0), 0);
  const members = organization?.users ?? [];

  const stats = [
    { label: "Projects", value: projects.length, icon: FolderRoot },
    { label: "Workflow runs", value: runs.length, icon: Workflow },
    { label: "Artifacts", value: artifactCount, icon: FileStack },
    { label: "Members", value: members.length, icon: Users },
  ];

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
              <Building2 className="h-3.5 w-3.5" />
              Organization
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
              {organization?.name ?? "Organization"}
            </h1>
            <p className="mt-1 text-sm text-secondary">
              {members.length} member{members.length === 1 ? "" : "s"} · {projects.length} project
              {projects.length === 1 ? "" : "s"} · {organization?.subscription_tier ?? "free"} plan
            </p>
          </div>
          <Button asChild className="gap-2">
            <Link href="/settings/team">
              Manage team
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </Button>
        </header>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-secondary">{stat.label}</span>
                <stat.icon className="h-4 w-4 text-secondary/40" />
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{stat.value}</p>
            </div>
          ))}
        </section>

        <div className="grid gap-5 lg:grid-cols-3">
          <section className="space-y-3 lg:col-span-2">
            <h2 className="text-sm font-semibold text-foreground">Projects</h2>
            {projects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center text-sm text-secondary">
                No projects in this organization yet.
              </div>
            ) : (
              <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-surface">
                {projects.map((project) => {
                  const latestRun = project.workflow_runs?.[0];
                  return (
                    <Link
                      key={project.id}
                      href={`/projects/${project.id}${latestRun ? `?run=${latestRun.id}` : ""}`}
                      className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-secondary/5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">{project.name}</p>
                        <p className="truncate text-xs text-secondary">{project.description}</p>
                      </div>
                      <div className="hidden items-center gap-1.5 sm:flex">
                        {(project.frameworks ?? []).slice(0, 3).map((framework) => (
                          <span
                            key={framework}
                            className="rounded border border-border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-secondary"
                          >
                            {framework}
                          </span>
                        ))}
                      </div>
                      <div className="w-16 text-right">
                        <p className={cn("text-sm font-semibold tabular-nums", scoreColor(latestRun?.health_score))}>
                          {latestRun?.health_score ?? "—"}
                        </p>
                        <p className="text-[10px] uppercase tracking-wider text-secondary/60">Health</p>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-secondary/40" />
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <aside className="space-y-5">
            <section className="rounded-xl border border-border bg-surface p-4">
              <div className="mb-3 flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold text-foreground">Members</h2>
              </div>
              {members.length === 0 ? (
                <p className="text-sm text-secondary">No members found.</p>
              ) : (
                <div className="space-y-3">
                  {members.map((member) => (
                    <div key={member.id} className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                        {member.full_name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{member.full_name}</p>
                        <p className="truncate text-xs text-secondary">{member.email}</p>
                      </div>
                      <span className="rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold uppercase text-secondary">
                        {member.role}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-border bg-surface p-4">
              <div className="mb-3 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold text-foreground">Governance</h2>
              </div>
              <div className="space-y-2 text-sm">
                <Link href="/reviews/dashboard" className="block text-secondary hover:text-primary">
                  Governance dashboard
                </Link>
                <Link href="/settings/team" className="block text-secondary hover:text-primary">
                  Invite and manage members
                </Link>
                <Link href="/settings/users" className="block text-secondary hover:text-primary">
                  User directory and roles
                </Link>
                <Link href="/settings/billing" className="block text-secondary hover:text-primary">
                  Plan and billing
                </Link>
                <Link href="/settings/guardian" className="block text-secondary hover:text-primary">
                  Guardian guardrails
                </Link>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
