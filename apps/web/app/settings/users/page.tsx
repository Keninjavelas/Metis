"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Shield, Search, Loader2, KeyRound, Users, ArrowUpRight, UserPlus } from "lucide-react";
import { PageHeader, Reveal } from "@/components/editorial";
import { Button } from "@/components/ui";
import { fetchOrganization } from "@/lib/api/organizations";
import { fetchProjects } from "@/lib/api";
import { cn } from "@/lib/utils";

const ROLE_DESCRIPTIONS: Record<string, string> = {
  admin: "Full control of billing, members, providers, and projects.",
  architect: "Can create projects, run pipelines, and manage providers.",
  member: "Can create and edit projects and run pipelines.",
  viewer: "Read-only access to projects, runs, and artifacts.",
};

export default function UserManagementPage() {
  const [search, setSearch] = useState("");

  const { data: organization, isLoading, isError, error } = useQuery({
    queryKey: ["organization"],
    queryFn: fetchOrganization,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });

  const members = useMemo(() => organization?.users ?? [], [organization]);
  const filtered = useMemo(
    () =>
      members.filter((member) =>
        `${member.full_name} ${member.email} ${member.role}`.toLowerCase().includes(search.toLowerCase())
      ),
    [members, search]
  );

  const roles = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const member of members) {
      counts[member.role] = (counts[member.role] ?? 0) + 1;
    }
    return counts;
  }, [members]);

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="01"
          kicker="Identity & access"
          title={
            <>
              {organization?.name ?? "Organization"} <em className="text-primary">directory.</em>
            </>
          }
          description={`${members.length} member${members.length === 1 ? "" : "s"} with access to ${projects.length} project${projects.length === 1 ? "" : "s"}.`}
          meta="Members / 001"
          actions={
            <Button asChild className="gap-2">
              <Link href="/settings/team">
                <UserPlus className="h-4 w-4" />
                Invite member
              </Link>
            </Button>
          }
        />

        {isError && (
          <div className="rounded-2xl border border-primary/20 bg-primary/[0.05] p-4 text-sm text-primary">
            {(error as Error)?.message || "Could not load organization members."}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/50" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, email, or role…"
              aria-label="Search members"
              className="h-10 w-full rounded-full border border-border bg-surface pl-10 pr-4 text-sm text-foreground shadow-xs outline-none transition-all placeholder:text-secondary/45 focus:border-primary/60 focus:ring-4 focus:ring-primary/10"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {Object.entries(roles).map(([role, count]) => (
              <span key={role} className="tag">
                {role} <span className="ml-1 text-primary">{String(count).padStart(2, "0")}</span>
              </span>
            ))}
          </div>
        </div>

        <Reveal>
          <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
            <ul className="divide-y divide-border md:hidden">
              {filtered.length === 0 ? (
                <li className="px-4 py-14 text-center">
                  <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-secondary/60">
                    {search ? "No results" : "00 / Empty roster"}
                  </span>
                  <p className="mt-2 font-display text-xl text-foreground">
                    {search ? "No members match your search." : "No members in this organization."}
                  </p>
                </li>
              ) : (
                filtered.map((member) => (
                  <li key={member.id} className="flex items-start gap-3 p-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-[11px] font-medium text-primary">
                      {member.full_name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-foreground">{member.full_name}</p>
                      <p className="truncate text-[11px] text-secondary">{member.email}</p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span className={cn("tag", member.role === "admin" ? "tag-accent" : "")}>{member.role}</span>
                        <span className="text-[11px] text-secondary/80">
                          Joined{" "}
                          {new Date(member.created_at).toLocaleDateString(undefined, {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </div>
                    </div>
                  </li>
                ))
              )}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-background/60">
                    <th className="px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">Member</th>
                    <th className="px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">Role</th>
                    <th className="hidden px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary md:table-cell">Organization</th>
                    <th className="px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-14 text-center">
                        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-secondary/60">
                          {search ? "No results" : "00 / Empty roster"}
                        </span>
                        <p className="mt-2 font-display text-xl text-foreground">
                          {search ? "No members match your search." : "No members in this organization."}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filtered.map((member) => (
                      <tr key={member.id} className="transition-colors hover:bg-background/70">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-[11px] font-medium text-primary">
                              {member.full_name.charAt(0).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">{member.full_name}</p>
                              <p className="truncate text-xs text-secondary">{member.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="space-y-1">
                            <span className={cn("tag", member.role === "admin" ? "tag-accent" : "")}>{member.role}</span>
                            <p className="max-w-xs text-xs leading-relaxed text-secondary">
                              {ROLE_DESCRIPTIONS[member.role] ?? "Organization member."}
                            </p>
                          </div>
                        </td>
                        <td className="hidden px-5 py-4 text-xs text-secondary md:table-cell">
                          {organization?.name}
                        </td>
                        <td className="px-5 py-4 text-xs text-secondary">
                          {new Date(member.created_at).toLocaleDateString(undefined, {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </Reveal>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-card">
            <div className="flex items-center gap-2.5 text-primary">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
                <KeyRound className="h-4 w-4" />
              </span>
              <p className="eyebrow">02 / Access control</p>
            </div>
            <h2 className="mt-3 font-display text-xl text-foreground">Enforced, not just hidden</h2>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Requests are authorized with organization-scoped JWT sessions. Admin-only actions such as member
              management, provider removal, and benchmark runs are enforced by the API, not just hidden in the UI.
            </p>
            <Link href="/settings/team" className="link-arrow mt-4 text-xs font-semibold text-primary">
              Manage members and roles <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-6 shadow-card">
            <div className="flex items-center gap-2.5 text-primary">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
                <Users className="h-4 w-4" />
              </span>
              <p className="eyebrow">03 / Seats</p>
            </div>
            <h2 className="mt-3 font-display text-xl text-foreground">Planned seats</h2>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Seat limits depend on your subscription tier. The team page shows the enforced limit reported by the
              API for this organization.
            </p>
            <Link href="/pricing" className="link-arrow mt-4 text-xs font-semibold text-primary">
              Compare plans <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
