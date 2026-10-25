"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Users, FolderRoot, FileStack, Workflow, Loader2, ArrowUpRight, ShieldCheck } from "lucide-react";
import { PageHeader, SectionHeading } from "@/components/editorial";
import { Button } from "@/components/ui";
import { fetchOrganization } from "@/lib/api/organizations";
import { fetchProjects } from "@/lib/api";
import { cn } from "@/lib/utils";

function scoreColor(value?: number | null) {
  if (value == null) return "text-secondary";
  if (value >= 80) return "text-accent";
  if (value >= 60) return "text-amber-500";
  return "text-primary";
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
      <div className="flex flex-1 items-center justify-center bg-background">
        <span className="flex items-center gap-2 text-[13px] text-secondary">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading organization
        </span>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="09"
          kicker="Organization / Directory"
          title={`${organization?.name ?? "Organization"}.`}
          description="The people, projects, and governance record that make up this workspace."
          meta={`${organization?.subscription_tier ?? "free"} plan`}
          actions={
            <Button asChild className="gap-2">
              <Link href="/settings/team">
                Manage team
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </Button>
          }
        />

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-border bg-surface p-5 shadow-card">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-secondary">{stat.label}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/[0.07] text-primary">
                  <stat.icon className="h-4 w-4" />
                </span>
              </div>
              <p className="stat-value mt-3 text-3xl text-foreground">{stat.value}</p>
            </div>
          ))}
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <section className="min-w-0 space-y-5 lg:col-span-2">
            <SectionHeading index="01" title="Projects" meta={`${projects.length} on file`} />
            {projects.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-12 text-center">
                <p className="font-display text-2xl text-foreground">Nothing on file yet.</p>
                <p className="mt-1 text-[13px] text-secondary">No projects in this organization yet.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {projects.map((project) => {
                  const latestRun = project.workflow_runs?.[0];
                  return (
                    <Link
                      key={project.id}
                      href={`/projects/${project.id}${latestRun ? `?run=${latestRun.id}` : ""}`}
                      className="group flex items-center gap-4 rounded-xl border border-border bg-surface p-4 shadow-xs transition-all duration-200 hover:border-foreground/15 hover:shadow-card"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-lg leading-tight text-foreground">{project.name}</p>
                        <p className="mt-1 truncate text-[12px] text-secondary">{project.description}</p>
                      </div>
                      <div className="hidden items-center gap-1.5 sm:flex">
                        {(project.frameworks ?? []).slice(0, 3).map((framework) => (
                          <span key={framework} className="tag">
                            {framework}
                          </span>
                        ))}
                      </div>
                      <div className="w-16 shrink-0 text-right">
                        <p className={cn("font-display text-xl tabular-nums leading-none", scoreColor(latestRun?.health_score))}>
                          {latestRun?.health_score ?? "—"}
                        </p>
                        <p className="mt-1.5 text-[10px] font-medium uppercase tracking-[0.08em] text-secondary/60">
                          Health
                        </p>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-secondary/40 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <aside className="space-y-5">
            <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
              <div className="flex items-baseline justify-between border-b border-border pb-3">
                <h2 className="font-display text-xl leading-none text-foreground">Members</h2>
                <span className="rounded-full bg-background px-2 py-0.5 text-[11px] font-semibold text-secondary">{members.length}</span>
              </div>
              {members.length === 0 ? (
                <p className="pt-4 text-[13px] text-secondary">No members found.</p>
              ) : (
                <div className="divide-y divide-border/70">
                  {members.map((member, index) => (
                    <div key={member.id} className="flex items-center gap-3 py-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 font-display text-base text-primary">
                        {member.full_name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-foreground">{member.full_name}</p>
                        <p className="truncate text-[11px] text-secondary">{member.email}</p>
                      </div>
                      <span className="tag">{member.role}</span>
                      <span className="hidden text-[10px] font-medium text-secondary/50 sm:inline">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-surface p-5 shadow-card">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
                <h2 className="font-display text-xl leading-none text-foreground">Governance</h2>
              </div>
              <div className="divide-y divide-border/70">
                {[
                  { href: "/reviews/dashboard", label: "Governance dashboard" },
                  { href: "/settings/team", label: "Invite and manage members" },
                  { href: "/settings/users", label: "User directory and roles" },
                  { href: "/settings/billing", label: "Plan and billing" },
                  { href: "/settings/guardian", label: "Guardian guardrails" },
                ].map((item, index) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex items-center justify-between gap-3 py-3 text-[13px] text-secondary transition-colors hover:text-foreground"
                  >
                    <span className="flex items-baseline gap-3">
                      <span className="text-[10px] font-medium text-primary">{String(index + 1).padStart(2, "0")}</span>
                      {item.label}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-secondary/40 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
                  </Link>
                ))}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
