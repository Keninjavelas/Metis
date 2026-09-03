"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Users,
  UserPlus,
  Trash2,
  Shield,
  Eye,
  UserCheck,
  Search,
  Mail,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Copy,
  Building2,
  Crown,
  Sparkles,
} from "lucide-react";
import { getTeamMembers, inviteTeamMember, removeTeamMember, TeamMember } from "@/lib/api/team";
import { Button, Input, Badge } from "@/components/ui";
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
        return <Crown className="h-3.5 w-3.5 text-amber-500" />;
      case "architect":
      case "member":
        return <UserCheck className="h-3.5 w-3.5 text-blue-500" />;
      case "viewer":
      default:
        return <Eye className="h-3.5 w-3.5 text-secondary" />;
    }
  };

  const getRoleBadgeTone = (role: string) => {
    switch (role.toLowerCase()) {
      case "admin":
        return "warm";
      case "architect":
      case "member":
        return "primary";
      case "viewer":
      default:
        return "default";
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <div className="flex-1 overflow-y-auto px-6 sm:px-12 py-10">
        <div className="max-w-5xl mx-auto space-y-8">
          
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/40 pb-6">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-3xl font-bold tracking-tight text-foreground">Team Management</h1>
                <Badge tone={isEnterprise ? "warm" : "primary"} className="normal-case">
                  {tier.toUpperCase()} PLAN
                </Badge>
              </div>
              <p className="text-secondary text-sm mt-1">
                Manage organization members, invite new teammates, and assign role-based permissions.
              </p>
            </div>

            <Button
              onClick={() => setIsInviteModalOpen(true)}
              className="inline-flex items-center gap-2 self-start sm:self-auto"
            >
              <UserPlus className="h-4 w-4" />
              Invite Teammate
            </Button>
          </div>

          {/* Plan Limits Card */}
          <div className="rounded-xl border border-border/60 bg-card p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Users className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">Seat Usage & Plan Capacity</h3>
                  <p className="text-xs text-secondary mt-0.5">
                    {isEnterprise
                      ? "Enterprise tier includes unlimited team seats and custom permissions."
                      : `You have used ${seatsUsed} of your ${maxSeats} available team seats.`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 sm:border-l sm:border-border/60 sm:pl-6">
                <div className="text-right">
                  <p className="text-xs text-secondary uppercase font-semibold tracking-wider">Seats Occupied</p>
                  <p className="text-2xl font-black text-foreground">
                    {isEnterprise ? `${seatsUsed} / Unlimited` : `${seatsUsed} / ${maxSeats}`}
                  </p>
                </div>
              </div>
            </div>

            {/* Capacity Progress Bar */}
            {!isEnterprise && (
              <div className="mt-4 w-full bg-secondary/10 rounded-full h-2 overflow-hidden">
                <div
                  className={cn(
                    "h-full transition-all duration-500 rounded-full",
                    seatsUsed / maxSeats > 0.9 ? "bg-red-500" : "bg-primary"
                  )}
                  style={{ width: `${Math.min(100, (seatsUsed / maxSeats) * 100)}%` }}
                />
              </div>
            )}
          </div>

          {/* Members Controls: Search */}
          <div className="flex items-center justify-between gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-secondary/60" />
              <input
                type="text"
                placeholder="Search by name, email, or role..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-border/80 bg-background text-foreground placeholder:text-secondary/50 focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <p className="text-xs text-secondary font-medium">
              Showing {filteredMembers.length} member{filteredMembers.length !== 1 ? "s" : ""}
            </p>
          </div>

          {/* Error Banner */}
          {isError && (
            <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-600 text-sm flex items-center gap-3">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <p>{(error as Error)?.message || "Failed to load team members."}</p>
            </div>
          )}

          {/* Members Table */}
          <div className="rounded-xl border border-border/60 bg-card overflow-hidden shadow-sm">
            {isLoading ? (
              <div className="p-12 text-center text-secondary space-y-3">
                <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                <p className="text-sm">Loading team members...</p>
              </div>
            ) : filteredMembers.length === 0 ? (
              <div className="p-12 text-center text-secondary space-y-3">
                <Users className="h-10 w-10 mx-auto text-secondary/40" />
                <p className="text-base font-semibold text-foreground">No team members found</p>
                <p className="text-xs max-w-sm mx-auto">
                  {searchQuery
                    ? "No members match your search criteria. Try a different query."
                    : "Start building your architecture engineering team by inviting team members."}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-secondary/5 border-b border-border/60 text-xs uppercase font-semibold text-secondary tracking-wider">
                    <tr>
                      <th className="px-6 py-4">User</th>
                      <th className="px-6 py-4">Role</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4">Joined / Invited</th>
                      <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {filteredMembers.map((member) => (
                      <tr key={member.id} className="hover:bg-secondary/5 transition-colors">
                        {/* Member Identity */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0">
                              {member.full_name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-semibold text-foreground">{member.full_name}</p>
                              <p className="text-xs text-secondary">{member.email}</p>
                            </div>
                          </div>
                        </td>

                        {/* Role Badge */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1.5">
                            <Badge tone={getRoleBadgeTone(member.role)} className="inline-flex items-center gap-1">
                              {getRoleIcon(member.role)}
                              <span>{member.role.toUpperCase()}</span>
                            </Badge>
                          </div>
                        </td>

                        {/* Status */}
                        <td className="px-6 py-4">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border",
                              member.status === "Active"
                                ? "bg-green-500/10 text-green-600 border-green-500/20"
                                : "bg-amber-500/10 text-amber-600 border-amber-500/20"
                            )}
                          >
                            <span
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                member.status === "Active" ? "bg-green-500" : "bg-amber-500 animate-pulse"
                              )}
                            />
                            {member.status}
                          </span>
                        </td>

                        {/* Joined Date */}
                        <td className="px-6 py-4 text-xs text-secondary">
                          {new Date(member.created_at).toLocaleDateString(undefined, {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </td>

                        {/* Actions */}
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => setUserToRemove(member)}
                            className="p-2 text-secondary hover:text-red-600 hover:bg-red-500/10 rounded-lg transition-colors"
                            title="Remove member"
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

      {/* Invite User Modal */}
      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border/80 rounded-2xl w-full max-w-lg shadow-2xl p-6 relative space-y-6">
            <button
              onClick={resetInviteForm}
              className="absolute top-5 right-5 text-secondary hover:text-foreground p-1 rounded-lg hover:bg-secondary/10 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <div>
              <h2 className="text-xl font-bold text-foreground">Invite Teammate</h2>
              <p className="text-xs text-secondary mt-1">
                Send an invitation to join your organization workspace.
              </p>
            </div>

            {inviteSuccessData ? (
              <div className="space-y-4 py-2">
                <div className="p-4 rounded-xl bg-green-500/10 border border-green-500/20 text-green-600 text-sm space-y-2">
                  <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                    Invitation Link Generated!
                  </div>
                  <p className="text-xs text-green-700 dark:text-green-400">
                    An invitation was created for <span className="font-bold">{inviteSuccessData.email}</span>. You can copy the sign-up link below:
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${typeof window !== "undefined" ? window.location.origin : ""}${inviteSuccessData.invite_url}`}
                    className="w-full text-xs font-mono px-3 py-2.5 rounded-lg border border-border bg-background text-foreground"
                  />
                  <Button onClick={copyInviteLink} variant="outline" className="shrink-0 inline-flex items-center gap-1.5">
                    {copiedLink ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                    {copiedLink ? "Copied!" : "Copy"}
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
                  <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-600 text-xs">
                    {(inviteMutation.error as Error)?.message || "Failed to send invitation."}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Email Address *</label>
                  <Input
                    type="email"
                    required
                    placeholder="colleague@company.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Full Name (Optional)</label>
                  <Input
                    type="text"
                    placeholder="Jane Doe"
                    value={inviteFullName}
                    onChange={(e) => setInviteFullName(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Assign Role *</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="admin">Admin - Full access to team, billing & projects</option>
                    <option value="member">Member - Create and modify architecture diagrams</option>
                    <option value="viewer">Viewer - Read-only access to reviews & diagrams</option>
                  </select>
                </div>

                <div className="pt-4 flex justify-end gap-3 border-t border-border/40">
                  <Button type="button" variant="outline" onClick={resetInviteForm}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={inviteMutation.isPending} className="inline-flex items-center gap-2">
                    {inviteMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    Send Invitation
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Remove Confirmation Modal */}
      {userToRemove && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border/80 rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-foreground">Remove Team Member?</h3>
            <p className="text-xs text-secondary leading-relaxed">
              Are you sure you want to remove <span className="font-semibold text-foreground">{userToRemove.email}</span>? This action will revoke their access to all organization projects and artifacts immediately.
            </p>

            {removeMutation.isError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-600 text-xs">
                {(removeMutation.error as Error)?.message || "Failed to remove team member."}
              </div>
            )}

            <div className="pt-2 flex justify-end gap-3">
              <Button variant="outline" onClick={() => setUserToRemove(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                className="bg-red-600 hover:bg-red-700 text-white"
                disabled={removeMutation.isPending}
                onClick={() => removeMutation.mutate(userToRemove.id)}
              >
                {removeMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                Confirm Remove
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
