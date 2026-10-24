"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Check, ExternalLink, Loader2 } from "lucide-react";
import Script from "next/script";

import { Badge, Button } from "@/components/ui";
import { fetchClient } from "@/lib/api/client";

const BILLING_ENABLED = process.env.NEXT_PUBLIC_ENABLE_BILLING === "true";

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

const PLAN_COPY = [
  {
    tier: "pro",
    name: "Pro",
    price: "₹665",
    description: "For solo architects who need more projects and run history.",
    features: ["5 members", "100 projects", "100 runs per project", "Knowledge search"],
  },
  {
    tier: "team",
    name: "Team",
    price: "₹2,375",
    description: "For architecture teams that need shared capacity and governance.",
    features: ["15 members", "500 projects", "500 runs per project", "Governance reviews"],
  },
  {
    tier: "enterprise",
    name: "Enterprise",
    price: "Custom",
    description: "For large organizations with long retention requirements.",
    features: ["Up to 10,000 members and projects", "Up to 10,000 runs per project", "7-year audit retention"],
  },
];

export default function SettingsBillingPage() {
  const [loadingTier, setLoadingTier] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const { data: usageData, isLoading, isError } = useQuery({
    queryKey: ["org-usage"],
    queryFn: () => fetchClient("/organizations/me/usage/detailed"),
  });

  const handleUpgrade = async (tier: string) => {
    setCheckoutError(null);

    if (tier === "enterprise") {
      window.location.href = "mailto:sales@metis.ai?subject=Enterprise%20plan%20inquiry";
      return;
    }

    if (!BILLING_ENABLED) {
      window.location.href = "/pricing";
      return;
    }

    setLoadingTier(tier);
    try {
      const data = await fetchClient(`/pricing/checkout?tier=${tier}`);
      if (!data.checkout_url) {
        throw new Error("Checkout did not return a URL.");
      }

      if ((window as any).LemonSqueezy) {
        (window as any).LemonSqueezy.Url.Open(data.checkout_url);
      } else {
        window.location.href = data.checkout_url;
      }
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : "Failed to start checkout.");
    } finally {
      setLoadingTier(null);
    }
  };

  const currentTier = usageData?.tier ?? "unknown";
  const features: UsageFeature[] = Array.isArray(usageData?.features) ? usageData.features : [];

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      {BILLING_ENABLED && <Script src="https://assets.lemonsqueezy.com/lemon.js" strategy="lazyOnload" />}

      <div className="mx-auto max-w-4xl space-y-6 px-5 py-8 lg:px-8">
        <header className="border-b border-border pb-6">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">Settings</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Billing and usage</h1>
          <p className="mt-2 max-w-2xl text-sm text-secondary">
            Review your current plan, entitlement usage, and available upgrades.
          </p>
        </header>

        {!BILLING_ENABLED && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Paid checkout is not configured on this deployment. Your workspace stays on the Starter limits; contact{" "}
              <a className="font-medium underline" href="mailto:sales@metis.ai">
                sales@metis.ai
              </a>{" "}
              for an upgrade.
            </p>
          </div>
        )}

        {isError && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-400">
            Usage and plan limits could not be loaded.
          </div>
        )}

        {checkoutError && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-400">
            {checkoutError}
          </div>
        )}

        <section className="rounded-xl border border-border bg-surface p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-secondary">Current plan</p>
              <div className="mt-1 flex items-center gap-2">
                <h2 className="text-xl font-semibold capitalize text-foreground">
                  {isLoading ? "Loading" : currentTier === "starter" ? "Starter" : currentTier}
                </h2>
                {!isLoading && currentTier === "starter" && <Badge tone="default">Free</Badge>}
              </div>
            </div>

            {BILLING_ENABLED && (
              <a
                href="https://app.lemonsqueezy.com/my-orders"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-secondary/5"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Manage billing
              </a>
            )}
          </div>

          <div className="mt-5 border-t border-border pt-5">
            {isLoading ? (
              <div className="flex items-center gap-2 text-sm text-secondary">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading entitlements
              </div>
            ) : features.length === 0 ? (
              <p className="text-sm text-secondary">No entitlement data is recorded for this organization.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {features.map((feature) => {
                  const label = FEATURE_LABELS[feature.feature] ?? feature.feature.replace(/_/g, " ");
                  const isBoolean = feature.type === "boolean";
                  const percentage = feature.percentage ?? 0;

                  return (
                    <div key={feature.feature}>
                      <p className="text-xs text-secondary">{label}</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">
                        {isBoolean
                          ? feature.allowed
                            ? "Included"
                            : "Not included"
                          : feature.limit != null
                            ? `${feature.current ?? 0} / ${feature.limit}`
                            : "Not set"}
                      </p>
                      {!isBoolean && feature.limit != null && (
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary/10">
                          <div
                            className={`h-full rounded-full ${
                              feature.exceeded ? "bg-red-500" : feature.warning ? "bg-amber-500" : "bg-primary"
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
                          />
                        </div>
                      )}
                      {feature.warning && (
                        <p className={`mt-1 text-[11px] font-medium ${feature.exceeded ? "text-red-500" : "text-amber-500"}`}>
                          {feature.exceeded ? "Limit reached" : "Approaching limit"}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-foreground">Upgrade</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {PLAN_COPY.map((plan) => {
              const isCurrent = currentTier === plan.tier;
              const isPending = loadingTier === plan.tier;
              const isCheckoutDisabled = plan.tier !== "enterprise" && !BILLING_ENABLED;

              return (
                <div key={plan.tier} className="flex flex-col rounded-xl border border-border bg-surface p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">{plan.name}</h3>
                    {plan.tier === "pro" && <Badge tone="primary">Popular</Badge>}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-2xl font-semibold text-foreground">{plan.price}</span>
                    {plan.price !== "Custom" && <span className="text-xs text-secondary">/month</span>}
                  </div>
                  <p className="mt-2 min-h-10 text-sm text-secondary">{plan.description}</p>

                  <ul className="mt-3 flex-1 space-y-1.5 border-t border-border pt-3">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-sm text-foreground">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        {feature}
                      </li>
                    ))}
                  </ul>

                  <Button
                    onClick={() => handleUpgrade(plan.tier)}
                    disabled={isPending || isCurrent || isCheckoutDisabled}
                    variant={plan.tier === "pro" ? "primary" : "outline"}
                    className="mt-4 w-full rounded-lg"
                    title={isCheckoutDisabled ? "Checkout is not enabled in this deployment" : undefined}
                  >
                    {isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                    {isCurrent
                      ? "Current plan"
                      : isCheckoutDisabled
                        ? "Checkout unavailable"
                        : plan.tier === "enterprise"
                          ? "Contact sales"
                          : `Upgrade to ${plan.name}`}
                  </Button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
