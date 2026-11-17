"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  CreditCard,
  ExternalLink,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import Script from "next/script";

import { PageHeader, Reveal, SectionHeading } from "@/components/editorial";
import { Button } from "@/components/ui";
import { fetchClient } from "@/lib/api/client";

const BILLING_ENABLED = process.env.NEXT_PUBLIC_ENABLE_BILLING === "true";

type CurrencyCode = "USD" | "EUR" | "INR";

const CURRENCY_PRICES: Record<
  CurrencyCode,
  { starter: string; pro: string; team: string; note: string }
> = {
  USD: {
    starter: "$0",
    pro: "$9",
    team: "$29",
    note: "Billed in USD worldwide via Lemon Squeezy Merchant of Record.",
  },
  EUR: {
    starter: "€0",
    pro: "€8",
    team: "€27",
    note: "Indicative EUR pricing; EU VAT handled automatically at checkout.",
  },
  INR: {
    starter: "₹0",
    pro: "₹665",
    team: "₹2,375",
    note: "Indicative INR pricing; UPI & cards supported via Lemon Squeezy.",
  },
};

const FEATURE_LABELS: Record<string, string> = {
  max_users: "Members",
  max_projects: "Projects",
  max_workflow_runs_per_project: "Runs per project",
  byok_allowed: "Bring your own key",
  audit_retention_days: "Audit retention",
};

type UsageFeature = {
  feature: string;
  metric?: string;
  limit?: number;
  current?: number;
  percentage?: number;
  allowed?: boolean;
  type?: string;
  warning?: boolean;
  exceeded?: boolean;
};

type QuotaBucket = {
  used: number;
  limit: number;
};

type SubscriptionUsageResponse = {
  organization_id: string;
  tier: string;
  period: string;
  active_seats?: number;
  max_users?: number;
  monte_carlo_runs_used?: number;
  max_monte_carlo_runs_per_month?: number;
  guardian_scans_used?: number;
  max_guardian_scans_per_month?: number;
  seats?: QuotaBucket;
  monte_carlo_runs?: QuotaBucket;
  guardian_scans?: QuotaBucket;
  features?: UsageFeature[];
};

type PortalResponse = {
  status: "live" | "sandbox";
  tier: string;
  portal_url: string;
  update_payment_method_url?: string;
  renewal_date?: string;
  subscription_id?: string;
  invoices?: Array<{
    id: string;
    date: string;
    period: string;
    amount_usd: number;
    status: string;
    description: string;
  }>;
};

const PLAN_COPY = [
  {
    tier: "pro" as const,
    name: "Pro",
    description: "For solo architects who need more projects and run history.",
    features: [
      "5 members",
      "100 projects",
      "250 Monte Carlo runs / mo",
      "30 Guardian drift scans / mo",
      "Knowledge search",
    ],
  },
  {
    tier: "team" as const,
    name: "Team",
    description: "For architecture teams that need shared capacity and governance.",
    features: [
      "15 members",
      "500 projects",
      "1,000 Monte Carlo runs / mo",
      "250 Guardian drift scans / mo",
      "Governance reviews",
    ],
  },
  {
    tier: "enterprise" as const,
    name: "Enterprise",
    description: "For large organizations with long retention requirements.",
    features: [
      "Up to 10,000 members and projects",
      "10,000 Monte Carlo & Guardian runs / mo",
      "7-year audit retention & SSO",
    ],
  },
];

export default function SettingsBillingPage() {
  const [loadingTier, setLoadingTier] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [currency, setCurrency] = useState<CurrencyCode>("USD");
  const [sandboxCheckoutTier, setSandboxCheckoutTier] = useState<"pro" | "team" | null>(null);
  const [portalDrawerData, setPortalDrawerData] = useState<PortalResponse | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("metis_currency");
      if (saved === "USD" || saved === "EUR" || saved === "INR") {
        setCurrency(saved);
      }
      const params = new URLSearchParams(window.location.search);
      const checkoutParam = params.get("sandbox_checkout");
      if (checkoutParam === "pro" || checkoutParam === "team") {
        setSandboxCheckoutTier(checkoutParam);
      }
    } catch {
      // Ignore storage or URL parsing issues.
    }
  }, []);

  const updateCurrency = (code: CurrencyCode) => {
    setCurrency(code);
    try {
      window.localStorage.setItem("metis_currency", code);
    } catch {
      // Ignore storage failures.
    }
  };

  const {
    data: usageData,
    isLoading,
    isError,
  } = useQuery<SubscriptionUsageResponse>({
    queryKey: ["subscription-usage"],
    queryFn: () => fetchClient("/subscriptions/usage"),
  });

  const handleOpenPortal = async () => {
    setCheckoutError(null);
    setPortalLoading(true);
    try {
      const portal: PortalResponse = await fetchClient("/subscriptions/portal");
      if (portal.status === "live" && portal.portal_url.startsWith("http")) {
        window.open(portal.portal_url, "_blank", "noopener,noreferrer");
        return;
      }
      setPortalDrawerData(portal);
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : "Failed to open billing portal."
      );
    } finally {
      setPortalLoading(false);
    }
  };

  const handleUpgrade = async (tier: string) => {
    setCheckoutError(null);

    if (tier === "enterprise") {
      window.location.href = "mailto:sales@metis.ai?subject=Enterprise%20plan%20inquiry";
      return;
    }

    setLoadingTier(tier);
    try {
      const data = await fetchClient(`/pricing/checkout?tier=${tier}`);
      if (data.mode === "sandbox") {
        setSandboxCheckoutTier(tier === "team" ? "team" : "pro");
        return;
      }

      if (!data.checkout_url) {
        throw new Error("Checkout did not return a URL.");
      }

      if ((window as unknown as { LemonSqueezy?: { Url?: { Open: (url: string) => void } } }).LemonSqueezy?.Url) {
        (window as unknown as { LemonSqueezy: { Url: { Open: (url: string) => void } } }).LemonSqueezy.Url.Open(data.checkout_url);
      } else {
        window.location.href = data.checkout_url;
      }
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : "Failed to start checkout.");
    } finally {
      setLoadingTier(null);
    }
  };

  const currentTier = usageData?.tier ?? "starter";
  const features: UsageFeature[] = Array.isArray(usageData?.features) ? usageData.features : [];
  const priceTable = CURRENCY_PRICES[currency];

  const quotaMeters = [
    {
      label: "Team Seats",
      used: usageData?.seats?.used ?? usageData?.active_seats ?? 0,
      limit: usageData?.seats?.limit ?? usageData?.max_users ?? 1,
    },
    {
      label: "Monte Carlo Simulations (Monthly)",
      used: usageData?.monte_carlo_runs?.used ?? usageData?.monte_carlo_runs_used ?? 0,
      limit: usageData?.monte_carlo_runs?.limit ?? usageData?.max_monte_carlo_runs_per_month ?? 10,
    },
    {
      label: "Guardian Drift Scans (Monthly)",
      used: usageData?.guardian_scans?.used ?? usageData?.guardian_scans_used ?? 0,
      limit: usageData?.guardian_scans?.limit ?? usageData?.max_guardian_scans_per_month ?? 2,
    },
  ];

  const planPriceForTier = (tier: "pro" | "team" | "enterprise") => {
    if (tier === "pro") return priceTable.pro;
    if (tier === "team") return priceTable.team;
    return "Custom";
  };

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      {BILLING_ENABLED && <Script src="https://assets.lemonsqueezy.com/lemon.js" strategy="lazyOnload" />}

      <div className="mx-auto max-w-4xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="01"
          kicker="Settings / Billing"
          title={
            <>
              Plan and <em className="text-primary">usage.</em>
            </>
          }
          description="Review your current subscription, real-time entitlement quotas, invoices, and upgrade options."
          meta={`${currency} · ENTITLEMENTS`}
        />

        {isError && (
          <div className="rounded-r-xl border-l-2 border-primary bg-primary/[0.06] px-4 py-3 text-sm text-primary">
            Usage and plan limits could not be loaded.
          </div>
        )}

        {checkoutError && (
          <div className="rounded-r-xl border-l-2 border-primary bg-primary/[0.06] px-4 py-3 text-sm text-primary">
            {checkoutError}
          </div>
        )}

        <section className="rounded-2xl border border-border bg-surface p-6 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
            <div>
              <p className="eyebrow">Current plan</p>
              <div className="mt-2 flex items-baseline gap-3">
                <h2 className="font-display text-4xl capitalize leading-none text-foreground">
                  {isLoading ? "Loading" : currentTier === "starter" ? "Starter" : currentTier}
                </h2>
                {!isLoading && currentTier === "starter" && (
                  <span className="tag">{priceTable.starter} / Free</span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div
                className="inline-flex rounded-full border border-border bg-background p-1"
                role="group"
                aria-label="Billing currency"
              >
                {(["USD", "EUR", "INR"] as CurrencyCode[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => updateCurrency(code)}
                    className={`rounded-full px-3 py-1 font-mono text-[11px] font-semibold transition-colors ${
                      currency === code
                        ? "bg-primary text-primary-foreground"
                        : "text-secondary hover:text-foreground"
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenPortal}
                disabled={portalLoading}
              >
                {portalLoading ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                )}
                Manage Subscription &amp; Invoices
              </Button>
            </div>
          </div>

          <div className="space-y-6 pt-5">
            {isLoading ? (
              <div className="flex items-center gap-2 text-sm text-secondary">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading entitlements
              </div>
            ) : (
              <>
                <div className="grid gap-5 sm:grid-cols-3">
                  {quotaMeters.map((meter) => {
                    const pct = meter.limit > 0 ? Math.round((meter.used / meter.limit) * 100) : 0;
                    const exceeded = meter.used >= meter.limit;
                    const warning = !exceeded && pct >= 80;
                    return (
                      <div key={meter.label} className="rounded-xl border border-border/80 bg-background/50 p-4">
                        <p className="text-xs font-medium text-secondary">{meter.label}</p>
                        <p className="mt-1.5 font-display text-2xl leading-none text-foreground">
                          {meter.used} / {meter.limit}
                        </p>
                        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-border/70">
                          <div
                            className={`h-full rounded-full ${
                              exceeded ? "bg-primary" : warning ? "bg-amber-500" : "bg-accent"
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                          />
                        </div>
                        <p className="mt-1.5 font-mono text-[11px] text-secondary">{pct}% utilized</p>
                      </div>
                    );
                  })}
                </div>

                {features.length > 0 && (
                  <div className="grid gap-6 border-t border-border/70 pt-5 sm:grid-cols-2 lg:grid-cols-3">
                    {features.map((feature) => {
                      const label = FEATURE_LABELS[feature.feature] ?? feature.feature.replace(/_/g, " ");
                      const isBoolean = feature.type === "boolean";
                      const percentage = feature.percentage ?? 0;

                      return (
                        <div key={feature.feature}>
                          <p className="text-xs font-medium text-secondary">{label}</p>
                          <p className="mt-1.5 font-display text-2xl leading-none text-foreground">
                            {isBoolean
                              ? feature.allowed
                                ? "Included"
                                : "Not included"
                              : feature.limit != null && feature.current != null
                                ? `${feature.current} / ${feature.limit}`
                                : feature.limit != null
                                  ? `${feature.limit} days`
                                  : "Not set"}
                          </p>
                          {!isBoolean && feature.limit != null && feature.current != null && (
                            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-border/70">
                              <div
                                className={`h-full rounded-full ${
                                  feature.exceeded ? "bg-primary" : feature.warning ? "bg-amber-500" : "bg-accent"
                                }`}
                                style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {portalDrawerData && (
          <section className="rounded-2xl border border-primary/30 bg-surface p-6 shadow-card">
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  <p className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
                    Customer Billing Portal ({portalDrawerData.status})
                  </p>
                </div>
                <p className="mt-1 text-xs text-secondary">
                  Current plan: <span className="font-semibold capitalize text-foreground">{portalDrawerData.tier}</span>
                  {portalDrawerData.renewal_date ? ` · Next renewal cycle: ${portalDrawerData.renewal_date}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPortalDrawerData(null)}
                className="rounded-lg p-1.5 text-secondary hover:bg-background hover:text-foreground"
                aria-label="Close billing portal drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {(portalDrawerData.invoices ?? []).map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/60 px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-mono font-semibold text-foreground">{inv.id}</p>
                    <p className="text-secondary">
                      {inv.description} · {inv.date}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-foreground">${inv.amount_usd}.00 USD</span>
                    <span className="rounded-full border border-border px-2.5 py-0.5 font-mono text-[10px] uppercase text-secondary">
                      {inv.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-5">
          <SectionHeading index="02" title="Upgrade" meta={`Monthly · ${currency}`} />
          <p className="text-xs text-secondary">{priceTable.note}</p>
          <div className="grid gap-4 md:grid-cols-3">
            {PLAN_COPY.map((plan) => {
              const isCurrent = currentTier === plan.tier;
              const isPending = loadingTier === plan.tier;
              const displayPrice = planPriceForTier(plan.tier);

              return (
                <Reveal key={plan.tier}>
                  <div className="flex h-full flex-col rounded-2xl border border-border bg-surface p-6 shadow-card">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-xl text-foreground">{plan.name}</h3>
                      {plan.tier === "pro" && <span className="tag tag-accent">Popular</span>}
                    </div>
                    <div className="mt-3 flex items-baseline gap-1 rounded-xl bg-background/70 px-3 py-2.5">
                      <span className="font-display text-3xl leading-none text-foreground">{displayPrice}</span>
                      {displayPrice !== "Custom" && <span className="text-[11px] text-secondary">/month</span>}
                    </div>
                    <p className="mt-3 min-h-10 text-xs leading-relaxed text-secondary">{plan.description}</p>

                    <ul className="mt-3 flex-1 space-y-2 border-t border-border pt-3">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2 text-xs text-foreground">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                          {feature}
                        </li>
                      ))}
                    </ul>

                    <Button
                      onClick={() => handleUpgrade(plan.tier)}
                      disabled={isPending || isCurrent}
                      variant={plan.tier === "pro" ? "primary" : "outline"}
                      className="mt-4 w-full"
                    >
                      {isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                      {isCurrent
                        ? "Current plan"
                        : plan.tier === "enterprise"
                          ? "Contact sales"
                          : `Upgrade to ${plan.name}`}
                    </Button>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </section>
      </div>

      {sandboxCheckoutTier && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Sandbox Checkout Preview"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
              <div>
                <div className="flex items-center gap-2 text-primary">
                  <Sparkles className="h-4 w-4" />
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider">
                    Sandbox Checkout Preview
                  </span>
                </div>
                <h3 className="mt-1 font-display text-2xl capitalize text-foreground">
                  Metis {sandboxCheckoutTier} Plan
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSandboxCheckoutTier(null)}
                className="rounded-lg p-1.5 text-secondary hover:bg-background hover:text-foreground"
                aria-label="Close checkout preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-border bg-background/60 px-4 py-3">
                <span className="text-secondary">Monthly subscription ({currency})</span>
                <span className="font-display text-xl text-foreground">
                  {sandboxCheckoutTier === "pro" ? priceTable.pro : priceTable.team}/mo
                </span>
              </div>

              <div className="space-y-2 rounded-xl border border-border/70 bg-background/40 p-4 text-secondary">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <CreditCard className="h-3.5 w-3.5 text-primary" />
                  Merchant-of-Record Checkout Flow
                </div>
                <p>
                  In production, Lemon Squeezy acts as Merchant of Record, automatically handling
                  regional VAT/GST, UPI, cards, and PayPal in USD, EUR, and INR.
                </p>
                <div className="flex items-start gap-2 pt-1 text-[11px]">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>
                    Tier upgrades activate upon HMAC-SHA256 verified webhook delivery to{" "}
                    <code className="font-mono text-foreground">/webhooks/lemonsqueezy</code>.
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setSandboxCheckoutTier(null)}>
                Close Preview
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
