"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Users, UserPlus, Shield, Search, Loader2, KeyRound, Building2, ArrowUpRight } from "lucide-react";
import { Badge, Button } from "@/components/ui";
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
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
              <Shield className="h-3.5 w-3.5" />
              Identity & access
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
              {organization?.name ?? "Organization"} directory
            </h1>
            <p className="mt-1 text-sm text-secondary">
              {members.length} member{members.length === 1 ? "" : "s"} with access to {projects.length} project
              {projects.length === 1 ? "" : "s"}.
            </p>
          </div>
          <Button asChild className="gap-2">
            <Link href="/settings/team">
              <UserPlus className="h-4 w-4" />
              Invite member
            </Link>
          </Button>
        </header>

        {isError && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-500">
            {(error as Error)?.message || "Could not load organization members."}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/50" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, email, or role…"
              className="h-9 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
            />
          </div>
          {Object.entries(roles).map(([role, count]) => (
            <Badge key={role} className="border-border/60 px-2.5 py-1 text-[10px] uppercase tracking-wider">
              {role} · {count}
            </Badge>
          ))}
        </div>

        <section className="overflow-hidden rounded-xl border border-border bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border/60 bg-secondary/5 text-[10px] uppercase tracking-wider text-secondary">
                <tr>
                  <th className="px-4 py-3 font-semibold">Member</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Organization</th>
                  <th className="px-4 py-3 font-semibold">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-12 text-center text-sm text-secondary">
                      {search ? "No members match your search." : "No members in this organization."}
                    </td>
                  </tr>
                ) : (
                  filtered.map((member) => (
                    <tr key={member.id} className="transition-colors hover:bg-secondary/5">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                            {member.full_name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">{member.full_name}</p>
                            <p className="truncate text-xs text-secondary">{member.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          <Badge tone={member.role === "admin" ? "warm" : "primary"} className="text-[10px] uppercase">
                            {member.role}
                          </Badge>
                          <p className="max-w-xs text-xs text-secondary">
                            {ROLE_DESCRIPTIONS[member.role] ?? "Organization member."}
                          </p>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-secondary">
                        <span className="inline-flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5" />
                          {organization?.name}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-secondary">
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

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-border bg-surface p-5">
            <div className="flex items-center gap-2 text-primary">
              <KeyRound className="h-4 w-4" />
              <h2 className="text-sm font-semibold text-foreground">Access control</h2>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Requests are authorized with organization-scoped JWT sessions. Admin-only actions such as member
              management, provider removal, and benchmark runs are enforced by the API, not just hidden in the UI.
            </p>
            <Link href="/settings/team" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              Manage members and roles <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-xl border border-border bg-surface p-5">
            <div className="flex items-center gap-2 text-primary">
              <Users className="h-4 w-4" />
              <h2 className="text-sm font-semibold text-foreground">Planned seats</h2>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-secondary">
              Seat limits depend on your subscription tier. The team page shows the enforced limit reported by the
              API for this organization.
            </p>
            <Link href="/pricing" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              Compare plans <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
