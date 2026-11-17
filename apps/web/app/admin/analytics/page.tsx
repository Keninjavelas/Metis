"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  MessageSquare,
  Presentation,
  Search,
  Settings,
  Users,
} from "lucide-react";
import { PageHeader, SectionHeading } from "@/components/editorial";
import { fetchClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";

interface AccountCreator {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  email_verified: boolean;
  created_at: string;
  last_login_at: string | null;
}

interface AccountRow {
  organization_id: string;
  organization_name: string;
  subscription_tier: string;
  is_seeded: boolean;
  created_at: string;
  members: number;
  projects: number;
  demo_projects: number;
  creator: AccountCreator | null;
}

interface DirectorySummary {
  organizations: number;
  seeded_organizations: number;
  users: number;
  tiers: Record<string, number>;
  unverified_users: number;
  inactive_users: number;
  signups_last_7_days: number;
  signups_last_30_days: number;
  pro_or_above: number;
  circuit_breakers?: Record<string, { state: string; failures: number }>;
}

interface Directory {
  accounts: AccountRow[];
  total: number;
  page: number;
  page_size: number;
  summary: DirectorySummary;
}

interface FeedbackItem {
  id: string;
  type: string;
  description: string;
  status: string;
}

interface AdminUpiRequestItem {
  request_id: string;
  organization_id: string;
  organization_name: string;
  tier: string;
  amount_inr: number;
  utr: string;
  tx_ref?: string | null;
  submitted_by_email?: string | null;
  status: "pending" | "approved" | "rejected";
  created_at?: string | null;
}

const PAGE_SIZE = 25;
const TIER_ORDER = ["starter", "pro", "team", "enterprise"];
const PAID_TIERS = new Set(["pro", "team", "enterprise"]);

const dateFormat = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" });

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : dateFormat.format(parsed);
}

export default function AdminAnalyticsPage() {
  const queryClient = useQueryClient();
  const [tier, setTier] = useState<string>("");
  const [page, setPage] = useState(1);
  const [hideSeed, setHideSeed] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [adminNotice, setAdminNotice] = useState<string | null>(null);

  const patchOrgMutation = useMutation({
    mutationFn: ({ orgId, nextTier }: { orgId: string; nextTier: string }) =>
      fetchClient(`/admin/organizations/${orgId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier: nextTier }),
      }),
    onSuccess: (updated: any) => {
      setAdminNotice(`Updated ${updated.organization_name} to ${updated.subscription_tier} tier.`);
      queryClient.invalidateQueries({ queryKey: ["admin-accounts"] });
    },
    onError: (err: any) => setAdminNotice(err?.message || "Failed to update organization."),
  });

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [tier, search, hideSeed]);

  const directoryQuery = useQuery<Directory>({
    queryKey: ["admin-accounts", tier, search, page, hideSeed],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
      if (tier) params.set("tier", tier);
      if (search) params.set("q", search);
      if (hideSeed) params.set("include_seeded", "false");
      return fetchClient(`/admin/accounts?${params.toString()}`);
    },
  });

  const feedbackQuery = useQuery({
    queryKey: ["admin-feedback"],
    queryFn: () => fetchClient("/feedback"),
  });

  const upiRequestsQuery = useQuery<{ requests: AdminUpiRequestItem[]; upi_configured: boolean }>({
    queryKey: ["admin-upi-requests"],
    queryFn: () => fetchClient("/admin/upi-requests"),
  });

  const upiDecisionMutation = useMutation({
    mutationFn: ({ requestId, decision }: { requestId: string; decision: "approve" | "reject" }) =>
      fetchClient(`/admin/upi-requests/${requestId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      }),
    onSuccess: (res: any) => {
      setAdminNotice(`UPI request ${res.request_id} marked ${res.status} (${res.tier}).`);
      queryClient.invalidateQueries({ queryKey: ["admin-upi-requests"] });
      queryClient.invalidateQueries({ queryKey: ["admin-accounts"] });
    },
    onError: (err: any) => setAdminNotice(err?.message || "Failed to decide UPI request."),
  });

  const directory = directoryQuery.data;
  const summary = directory?.summary;
  const feedback: FeedbackItem[] = Array.isArray(feedbackQuery.data) ? feedbackQuery.data : [];
  const upiRequests: AdminUpiRequestItem[] = Array.isArray(upiRequestsQuery.data?.requests)
    ? upiRequestsQuery.data.requests
    : [];
  const gateError = directoryQuery.error ?? feedbackQuery.error;
  const forbidden = gateError instanceof Error && /platform administrator/i.test(gateError.message);
  const loading = directoryQuery.isPending || feedbackQuery.isLoading;

  const totalPages = directory ? Math.max(1, Math.ceil(directory.total / directory.page_size)) : 1;

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="12"
          kicker="Admin / Platform"
          title="Account ledger."
          description="Every workspace that has signed up, who created it, and which subscription tier it sits on. Read straight from the database."
          meta="Platform administrators only"
        />

        {loading ? (
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-5 py-4 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary shadow-card">
            <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading the ledger
          </div>
        ) : gateError ? (
          <div className="rounded-2xl border border-primary/25 bg-primary/[0.05] p-5 text-sm text-primary">
            {forbidden ? (
              <>
                <p className="font-medium">This account is not on the platform administrator list.</p>
                <p className="mt-2 text-secondary">
                  Signups make their creator an admin of their own organization only. Cross-account reads need your
                  email in the API&apos;s <code className="font-mono text-[12px]">PLATFORM_ADMIN_EMAILS</code>.
                </p>
              </>
            ) : (
              <p>{gateError.message}</p>
            )}
          </div>
        ) : (
          <>
            <section className="space-y-5">
              <SectionHeading
                index="01"
                title="Who is on the platform"
                meta={summary ? `${summary.organizations} orgs / ${summary.users} accounts` : undefined}
              />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  icon={Users}
                  label="Organizations"
                  value={summary?.organizations ?? 0}
                  note={
                    summary?.seeded_organizations
                      ? `incl. ${summary.seeded_organizations} from the demo seed`
                      : "Every signup creates one"
                  }
                />
                <StatCard
                  icon={Settings}
                  label="Paid or above"
                  value={summary?.pro_or_above ?? 0}
                  note={
                    summary?.seeded_organizations
                      ? "Pro, Team, Enterprise · seed excluded"
                      : "Pro, Team, Enterprise"
                  }
                />
                <StatCard
                  icon={Presentation}
                  label="New this week"
                  value={summary?.signups_last_7_days ?? 0}
                  note={`${summary?.signups_last_30_days ?? 0} in 30 days`}
                />
                <StatCard
                  icon={MessageSquare}
                  label="Unverified emails"
                  value={summary?.unverified_users ?? 0}
                  note={`${summary?.inactive_users ?? 0} deactivated`}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTier("")}
                  className={cn("tag transition-colors", tier === "" ? "tag-accent border-primary text-primary" : "hover:border-foreground/40")}
                >
                  all tiers
                </button>
                {TIER_ORDER.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTier(tier === value ? "" : value)}
                    className={cn(
                      "tag transition-colors",
                      tier === value ? "tag-accent border-primary text-primary" : "hover:border-foreground/40",
                    )}
                  >
                    {value}
                    <span className="ml-1.5 tabular-nums text-primary">
                      {String(summary?.tiers?.[value] ?? 0).padStart(2, "0")}
                    </span>
                  </button>
                ))}
                {summary?.seeded_organizations ? (
                  <button
                    type="button"
                    onClick={() => setHideSeed((value) => !value)}
                    aria-pressed={hideSeed}
                    className={cn(
                      "tag ml-auto transition-colors",
                      hideSeed ? "tag-accent border-primary text-primary" : "hover:border-foreground/40",
                    )}
                  >
                    {hideSeed ? "seed data hidden" : "hide seed data"}
                  </button>
                ) : null}
              </div>
              {summary?.circuit_breakers ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-[11px] text-secondary">
                  <span className="font-mono uppercase tracking-[0.12em]">Circuit breakers:</span>
                  {Object.entries(summary.circuit_breakers).map(([name, cb]) => (
                    <span key={name} className={cn("tag", cb.state === "closed" ? "tag-accent" : "")}>
                      {name}: {cb.state} ({cb.failures})
                    </span>
                  ))}
                </div>
              ) : null}
              {adminNotice ? (
                <p className="rounded-xl border border-accent/30 bg-accent/10 px-4 py-2 text-xs text-foreground">
                  {adminNotice}
                </p>
              ) : null}
            </section>

            <section className="space-y-5">
              <SectionHeading
                index="02"
                title="Accounts"
                meta={directory ? `${directory.total} match${directory.total === 1 ? "" : "es"}` : undefined}
                action={
                  <div className="relative w-full sm:w-72">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/60" />
                    <label htmlFor="account-search" className="sr-only">
                      Search accounts by email, name, or organization
                    </label>
                    <input
                      id="account-search"
                      value={searchInput}
                      onChange={(event) => setSearchInput(event.target.value)}
                      placeholder="Email, name, or organization"
                      className="h-10 w-full rounded-full border border-border bg-surface pl-10 pr-4 text-sm text-foreground shadow-xs outline-none transition-all placeholder:text-secondary/45 focus:border-primary/60 focus:ring-4 focus:ring-primary/10"
                    />
                  </div>
                }
              />

              <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
                <ul className="divide-y divide-border md:hidden">
                  {directory?.accounts.length ? (
                    directory.accounts.map((account) => (
                      <li key={account.organization_id} className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-foreground">
                              {account.creator?.email ?? account.organization_name}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-secondary">{account.organization_name}</p>
                            {account.is_seeded ? (
                              <div className="mt-2">
                                <SeededTag />
                              </div>
                            ) : null}
                          </div>
                          <TierTag tier={account.subscription_tier} />
                        </div>
                        <dl className="mt-3 grid grid-cols-3 gap-3 text-[11px]">
                          <LedgerFact label="Members" value={account.members} />
                          <LedgerFact label="Projects" value={account.projects} />
                          <LedgerFact label="Created" value={formatDate(account.created_at)} />
                        </dl>
                      </li>
                    ))
                  ) : (
                    <li className="p-4">
                      <EmptyRow />
                    </li>
                  )}
                </ul>

                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-background/60">
                        <th scope="col" className="px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">
                          Creator
                        </th>
                        <th scope="col" className="px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">
                          Organization
                        </th>
                        <th scope="col" className="px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">
                          Tier
                        </th>
                        <th scope="col" className="hidden px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary lg:table-cell">
                          Members
                        </th>
                        <th scope="col" className="hidden px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary lg:table-cell">
                          Projects
                        </th>
                        <th scope="col" className="hidden px-5 py-3.5 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary xl:table-cell">
                          Joined
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {directory?.accounts.length ? (
                        directory.accounts.map((account) => (
                          <tr key={account.organization_id} className="transition-colors hover:bg-background/70">
                            <td className="px-5 py-4">
                              <p className="truncate text-[13px] font-medium text-foreground">
                                {account.creator?.email ?? "No owner record"}
                              </p>
                              <p className="mt-0.5 truncate text-[11px] text-secondary">
                                {account.creator?.full_name ?? "—"}
                                {account.creator && !account.creator.email_verified ? (
                                  <span className="ml-2 text-amber-300/80">unverified</span>
                                ) : null}
                              </p>
                            </td>
                            <td className="px-5 py-4">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13px] text-foreground">{account.organization_name}</span>
                                {account.is_seeded ? <SeededTag /> : null}
                              </div>
                            </td>
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-2">
                                <TierTag tier={account.subscription_tier} />
                                <select
                                  aria-label={`Change tier for ${account.organization_name}`}
                                  value={account.subscription_tier}
                                  disabled={patchOrgMutation.isPending}
                                  onChange={(e) =>
                                    patchOrgMutation.mutate({
                                      orgId: account.organization_id,
                                      nextTier: e.target.value,
                                    })
                                  }
                                  className="rounded-lg border border-border bg-background px-2 py-1 text-xs text-foreground outline-none focus:border-primary/60"
                                >
                                  {TIER_ORDER.map((t) => (
                                    <option key={t} value={t}>
                                      {t}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </td>
                            <td className="hidden px-5 py-4 text-[13px] tabular-nums text-secondary lg:table-cell">
                              {account.members}
                            </td>
                            <td className="hidden px-5 py-4 text-[13px] tabular-nums text-secondary lg:table-cell">
                              {account.projects}
                              {account.demo_projects ? (
                                <span className="ml-1 text-[11px] text-secondary/60">
                                  ({account.demo_projects} demo)
                                </span>
                              ) : null}
                            </td>
                            <td className="hidden px-5 py-4 text-[13px] text-secondary xl:table-cell">
                              {formatDate(account.created_at)}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="px-4 py-14">
                            <EmptyRow />
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {directory && directory.total > directory.page_size ? (
                <div className="flex items-center justify-between gap-4 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">
                  <span>
                    Page {directory.page} of {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPage((value) => Math.max(1, value - 1))}
                      disabled={directory.page <= 1}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-colors hover:border-primary/60 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Previous page"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                      disabled={directory.page >= totalPages}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-colors hover:border-primary/60 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Next page"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : null}
            </section>

            <section className="space-y-5">
              <SectionHeading
                index="03"
                title="UPI payment verifications"
                meta={`${upiRequests.filter((r) => r.status === "pending").length} pending`}
              />
              {upiRequests.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-surface/40 px-6 py-8 text-center text-sm text-secondary">
                  No direct UPI UTR verification requests submitted yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {upiRequests.map((req) => (
                    <div
                      key={req.request_id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-5 shadow-card"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">{req.organization_name}</span>
                          <span className="tag tag-accent">{req.tier}</span>
                          <span className="font-mono text-xs text-secondary">₹{req.amount_inr} INR</span>
                          <span className="tag">{req.status}</span>
                        </div>
                        <p className="font-mono text-xs text-secondary">
                          UTR: <span className="text-foreground">{req.utr}</span>
                          {req.submitted_by_email ? ` · ${req.submitted_by_email}` : ""}
                        </p>
                      </div>
                      {req.status === "pending" && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={upiDecisionMutation.isPending}
                            onClick={() =>
                              upiDecisionMutation.mutate({
                                requestId: req.request_id,
                                decision: "approve",
                              })
                            }
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            Approve Upgrade
                          </button>
                          <button
                            type="button"
                            disabled={upiDecisionMutation.isPending}
                            onClick={() =>
                              upiDecisionMutation.mutate({
                                requestId: req.request_id,
                                decision: "reject",
                              })
                            }
                            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-secondary hover:border-primary/50 hover:text-primary disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-5">
              <SectionHeading
                index="04"
                title="Recent feedback"
                meta={`${feedback.length} entr${feedback.length === 1 ? "y" : "ies"}`}
              />
              {feedback.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-surface/40 px-6 py-12 text-center">
                  <p className="font-display text-2xl text-foreground">The ledger is empty.</p>
                  <p className="mt-1 text-sm text-secondary">No feedback has been submitted yet.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {feedback.map((item, index) => (
                    <article key={item.id} className="flex items-start gap-4 rounded-2xl border border-border bg-surface p-5 shadow-card">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <MessageSquare className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">
                            {item.type}
                          </span>
                          <span className={item.status === "new" ? "tag tag-accent" : "tag"}>
                            {item.status}
                          </span>
                          <span className="ml-auto text-[11px] font-medium tabular-nums text-secondary/50">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-foreground">{item.description}</p>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function TierTag({ tier }: { tier: string }) {
  return <span className={cn("tag", PAID_TIERS.has(tier) ? "tag-accent" : "")}>{tier}</span>;
}

function SeededTag() {
  return (
    <span className="tag border-dashed text-secondary/70" title="Created by the demo seed, not a signup.">
      seed data
    </span>
  );
}

function EmptyRow() {
  return (
    <div className="text-center">
      <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-secondary/60">
        00 / No accounts
      </span>
      <p className="mt-2 font-display text-xl text-foreground">No workspace matches this filter.</p>
    </div>
  );
}

function LedgerFact({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt className="text-[10px] font-medium uppercase tracking-[0.1em] text-secondary/60">{label}</dt>
      <dd className="mt-0.5 text-[12px] tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  note: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-secondary">{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/[0.07]">
          <Icon className="h-4 w-4 text-primary/70" />
        </span>
      </div>
      <p className="stat-value mt-5 text-5xl text-foreground">{value}</p>
      <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary/50">{note}</p>
    </div>
  );
}
