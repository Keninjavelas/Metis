"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Users,
  UserPlus,
  Trash2,
  Eye,
  UserCheck,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Copy,
  Crown,
} from "lucide-react";
import { getTeamMembers, inviteTeamMember, removeTeamMember, TeamMember } from "@/lib/api/team";
import { PageHeader } from "@/components/editorial";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

export default function TeamSettingsPage() {
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState("");
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [userToRemove, setUserToRemove] = useState<TeamMember | null>(null);
  
  // Invite form state
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("member");
  const [inviteFullName, setInviteFullName] = useState("");
  const [inviteSuccessData, setInviteSuccessData] = useState<{ email: string; invite_url: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Fetch team members
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["team-members"],
    queryFn: getTeamMembers,
    refetchOnWindowFocus: true,
  });

  // Invite mutation
  const inviteMutation = useMutation({
    mutationFn: inviteTeamMember,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["team-members"] });
      setInviteSuccessData({
        email: res.user.email,
        invite_url: res.invite_url,
      });
    },
  });

  // Remove mutation
  const removeMutation = useMutation({
    mutationFn: (userId: string) => removeTeamMember(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["team-members"] });
      setUserToRemove(null);
    },
  });

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;
    inviteMutation.mutate({
      email: inviteEmail,
      role: inviteRole,
      full_name: inviteFullName || undefined,
    });
  };

  const resetInviteForm = () => {
    setInviteEmail("");
    setInviteRole("member");
    setInviteFullName("");
    setInviteSuccessData(null);
    setIsInviteModalOpen(false);
    inviteMutation.reset();
  };

  const copyInviteLink = () => {
    if (!inviteSuccessData) return;
    const fullUrl = `${window.location.origin}${inviteSuccessData.invite_url}`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const members = data?.members || [];
  const seatsUsed = data?.seats_used || 0;
  const maxSeats = data?.max_seats || 5;
  const tier = data?.subscription_tier || "starter";
  const isEnterprise = tier === "enterprise";

  const filteredMembers = members.filter(
    (m) =>
      m.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.role.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getRoleIcon = (role: string) => {
    switch (role.toLowerCase()) {
      case "admin":
        return <Crown className="h-3 w-3 text-primary" />;
      case "architect":
      case "member":
        return <UserCheck className="h-3 w-3 text-accent" />;
      case "viewer":
      default:
        return <Eye className="h-3 w-3 text-secondary" />;
    }
  };

  return (
    <div className="flex flex-1 overflow-hidden bg-background">
      <div className="flex-1 overflow-y-auto px-5 py-10 lg:px-8 lg:py-14">
        <div className="mx-auto max-w-5xl space-y-10">
          <PageHeader
            index="01"
            kicker="Team"
            title={
              <>
                The people <em className="text-primary">on file.</em>
              </>
            }
            description="Manage organization members, invite new teammates, and assign role-based permissions."
            meta={`${tier.toUpperCase()} PLAN`}
            actions={
              <Button onClick={() => setIsInviteModalOpen(true)} className="gap-2">
                <UserPlus className="h-4 w-4" />
                Invite teammate
              </Button>
            }
          />

          <div className="border border-border bg-surface/40 p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <div className="border border-border bg-background p-3 text-primary">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <p className="eyebrow">Seat usage & plan capacity</p>
                  <p className="mt-1 text-sm text-secondary">
                    {isEnterprise
                      ? "Enterprise tier includes unlimited team seats and custom permissions."
                      : `You have used ${seatsUsed} of your ${maxSeats} available team seats.`}
                  </p>
                </div>
              </div>

              <div className="sm:border-l sm:border-border sm:pl-6">
                <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-secondary">Seats occupied</p>
                <p className="mt-1 font-display text-3xl leading-none text-foreground">
                  {isEnterprise ? `${seatsUsed} / ∞` : `${seatsUsed} / ${maxSeats}`}
                </p>
              </div>
            </div>

            {!isEnterprise && (
              <div className="mt-5 h-px w-full bg-border">
                <div
                  className={cn("h-px transition-all duration-500", seatsUsed / maxSeats > 0.9 ? "bg-primary" : "bg-accent")}
                  style={{ width: `${Math.min(100, (seatsUsed / maxSeats) * 100)}%` }}
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-y border-border py-3">
            <div className="relative max-w-sm flex-1">
              <Search className="absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary/60" />
              <input
                type="text"
                placeholder="Search by name, email, or role…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search team members"
                className="w-full border-b border-border bg-transparent py-2 pl-6 pr-4 text-xs text-foreground outline-none transition-colors placeholder:text-secondary/50 focus:border-primary"
              />
            </div>
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-secondary">
              Showing {filteredMembers.length} member{filteredMembers.length !== 1 ? "s" : ""}
            </p>
          </div>

          {isError && (
            <div className="flex items-center gap-3 border-l-2 border-primary bg-primary/[0.06] p-4 text-sm text-primary">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <p>{(error as Error)?.message || "Failed to load team members."}</p>
            </div>
          )}

          <div className="border border-border">
            {isLoading ? (
              <div className="space-y-3 p-12 text-center text-secondary">
                <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
                <p className="text-sm">Loading team members…</p>
              </div>
            ) : filteredMembers.length === 0 ? (
              <div className="space-y-2 p-14 text-center">
                <span className="font-mono text-2xs uppercase tracking-[0.2em] text-secondary/50">
                  {searchQuery ? "00 / No results" : "00 / Empty roster"}
                </span>
                <p className="font-display text-xl text-foreground">
                  {searchQuery ? "No team members found" : "Start building your team"}
                </p>
                <p className="mx-auto max-w-sm text-xs text-secondary">
                  {searchQuery
                    ? "No members match your search criteria. Try a different query."
                    : "Invite a teammate to begin your architecture engineering practice."}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="px-5 py-3 font-mono text-[9px] font-normal uppercase tracking-[0.18em] text-secondary">User</th>
                      <th className="px-5 py-3 font-mono text-[9px] font-normal uppercase tracking-[0.18em] text-secondary">Role</th>
                      <th className="px-5 py-3 font-mono text-[9px] font-normal uppercase tracking-[0.18em] text-secondary">Status</th>
                      <th className="px-5 py-3 font-mono text-[9px] font-normal uppercase tracking-[0.18em] text-secondary">Joined / invited</th>
                      <th className="px-5 py-3 text-right font-mono text-[9px] font-normal uppercase tracking-[0.18em] text-secondary">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredMembers.map((member) => (
                      <tr key={member.id} className="transition-colors hover:bg-surface/40">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-border font-mono text-[11px] text-primary">
                              {member.full_name.charAt(0).toUpperCase()}
                            </span>
                            <div>
                              <p className="font-medium text-foreground">{member.full_name}</p>
                              <p className="font-mono text-[10px] text-secondary">{member.email}</p>
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-4">
                          <span className={cn("tag inline-flex items-center gap-1", member.role.toLowerCase() === "admin" ? "tag-accent" : "")}>
                            {getRoleIcon(member.role)}
                            <span>{member.role.toUpperCase()}</span>
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em]",
                              member.status === "Active"
                                ? "border-accent/40 text-accent"
                                : "border-amber-500/40 text-amber-600 dark:text-amber-400"
                            )}
                          >
                            <span
                              className={cn(
                                "h-1.5 w-1.5",
                                member.status === "Active" ? "bg-accent" : "animate-pulse bg-amber-500"
                              )}
                            />
                            {member.status}
                          </span>
                        </td>

                        <td className="px-5 py-4 font-mono text-[10px] uppercase tracking-[0.12em] text-secondary">
                          {new Date(member.created_at).toLocaleDateString(undefined, {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </td>

                        <td className="px-5 py-4 text-right">
                          <button
                            onClick={() => setUserToRemove(member)}
                            className="p-2 text-secondary transition-colors hover:text-primary"
                            title="Remove member"
                            aria-label={`Remove ${member.full_name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="relative w-full max-w-lg space-y-6 border border-border bg-background p-6 shadow-plate">
            <button
              onClick={resetInviteForm}
              className="absolute right-4 top-4 p-1 text-secondary transition-colors hover:text-foreground"
              aria-label="Close invite dialog"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="border-b border-border pb-4">
              <span className="eyebrow">Invitation / 001</span>
              <h2 className="mt-2 font-display text-2xl text-foreground">Invite teammate</h2>
              <p className="mt-1 text-xs text-secondary">
                Send an invitation to join your organization workspace.
              </p>
            </div>

            {inviteSuccessData ? (
              <div className="space-y-4 py-2">
                <div className="space-y-2 border-l-2 border-accent bg-accent/[0.06] p-4 text-sm text-accent">
                  <div className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Invitation link generated
                  </div>
                  <p className="text-xs leading-relaxed text-secondary">
                    An invitation was created for <span className="font-semibold text-foreground">{inviteSuccessData.email}</span>. Copy the sign-up link below:
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${typeof window !== "undefined" ? window.location.origin : ""}${inviteSuccessData.invite_url}`}
                    className="w-full border border-border bg-surface/40 px-3 py-2.5 font-mono text-[11px] text-foreground"
                  />
                  <Button onClick={copyInviteLink} variant="outline" className="shrink-0 gap-1.5">
                    {copiedLink ? <CheckCircle2 className="h-4 w-4 text-accent" /> : <Copy className="h-4 w-4" />}
                    {copiedLink ? "Copied" : "Copy"}
                  </Button>
                </div>

                <div className="pt-2">
                  <Button onClick={resetInviteForm} className="w-full">
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleInviteSubmit} className="space-y-4">
                {inviteMutation.isError && (
                  <div className="border-l-2 border-primary bg-primary/[0.06] p-3 text-xs text-primary">
                    {(inviteMutation.error as Error)?.message || "Failed to send invitation."}
                  </div>
                )}

                <div className="space-y-2">
                  <label className="field-label" htmlFor="invite-email">Email address *</label>
                  <input
                    id="invite-email"
                    type="email"
                    required
                    placeholder="colleague@company.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    className="input-line"
                  />
                </div>

                <div className="space-y-2">
                  <label className="field-label" htmlFor="invite-name">Full name (optional)</label>
                  <input
                    id="invite-name"
                    type="text"
                    placeholder="Jane Doe"
                    value={inviteFullName}
                    onChange={(e) => setInviteFullName(e.target.value)}
                    className="input-line"
                  />
                </div>

                <div className="space-y-2">
                  <label className="field-label" htmlFor="invite-role">Assign role *</label>
                  <select
                    id="invite-role"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="w-full border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-primary"
                  >
                    <option value="admin">Admin — full access to team, billing & projects</option>
                    <option value="member">Member — create and modify architecture diagrams</option>
                    <option value="viewer">Viewer — read-only access to reviews & diagrams</option>
                  </select>
                </div>

                <div className="flex justify-end gap-3 border-t border-border pt-4">
                  <Button type="button" variant="outline" onClick={resetInviteForm}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={inviteMutation.isPending} className="gap-2">
                    {inviteMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    Send invitation
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {userToRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md space-y-4 border border-border bg-background p-6 shadow-plate">
            <span className="eyebrow">Revoke access</span>
            <h3 className="font-display text-2xl text-foreground">Remove team member?</h3>
            <p className="text-sm leading-relaxed text-secondary">
              Are you sure you want to remove <span className="font-medium text-foreground">{userToRemove.email}</span>? This action will revoke their access to all organization projects and artifacts immediately.
            </p>

            {removeMutation.isError && (
              <div className="border-l-2 border-primary bg-primary/[0.06] p-3 text-xs text-primary">
                {(removeMutation.error as Error)?.message || "Failed to remove team member."}
              </div>
            )}

            <div className="flex justify-end gap-3 border-t border-border pt-4">
              <Button variant="outline" onClick={() => setUserToRemove(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={removeMutation.isPending}
                onClick={() => removeMutation.mutate(userToRemove.id)}
              >
                {removeMutation.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Confirm remove
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
