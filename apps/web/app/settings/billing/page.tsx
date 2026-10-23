"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CreditCard, Check, Zap, ShieldCheck, ArrowRight, ExternalLink, Loader2, Sparkles, AlertCircle } from "lucide-react";
import { Button, Badge } from "@/components/ui";
import { fetchClient } from "@/lib/api/client";
import Script from "next/script";

const BILLING_ENABLED = process.env.NEXT_PUBLIC_ENABLE_BILLING !== "false";

const FEATURE_LABELS: Record<string, string> = {
  max_users: "Collaborative seats",
  max_projects: "Projects",
  max_workflow_runs_per_project: "Runs per project",
  byok_allowed: "Bring your own key",
  audit_retention_days: "Audit retention (days)",
};

export default function SettingsBillingPage() {
  const [loadingTier, setLoadingTier] = useState<string | null>(null);

  const { data: usageData, isLoading, isError } = useQuery({
    queryKey: ["org-usage"],
    queryFn: () => fetchClient("/organizations/me/usage/detailed"),
  });

  useEffect(() => {
    if (BILLING_ENABLED && typeof window !== "undefined" && (window as any).createLemonSqueezy) {
      (window as any).createLemonSqueezy();
    }
  }, []);

  const handleUpgrade = async (tierName: string) => {
    const normalized = tierName.toLowerCase().trim();
    if (normalized === "enterprise") {
      window.location.href = "mailto:sales@metis.ai?subject=Enterprise%20Plan%20Inquiry";
      return;
    }

    if (!BILLING_ENABLED) {
      window.location.href = "/pricing#plans";
      return;
    }

    setLoadingTier(tierName);
    try {
      const data = await fetchClient(`/pricing/checkout?tier=${normalized}`);
      const checkoutUrl = data.checkout_url;

      if (checkoutUrl) {
        if (typeof window !== "undefined" && (window as any).LemonSqueezy) {
          (window as any).LemonSqueezy.Url.Open(checkoutUrl);
        } else {
          window.open(checkoutUrl, "_blank");
        }
      }
    } catch (err) {
      console.error("Checkout trigger failed:", err);
      alert("Failed to initiate checkout session. Please try again.");
    } finally {
      setLoadingTier(null);
    }
  };

  const currentTier = usageData?.tier ?? "unknown";
  const features: Array<{
    feature: string;
    metric?: string;
    limit?: number;
    current?: number;
    allowed?: boolean;
    type?: string;
    warning?: boolean;
    exceeded?: boolean;
  }> = Array.isArray(usageData?.features) ? usageData.features : [];

  const getBadgeTone = (t: string) => {
    switch (t.toLowerCase()) {
      case "enterprise":
        return "warm";
      case "team":
      case "pro":
        return "primary";
      default:
        return "default";
    }
  };

  return (
    <div className="flex flex-1 overflow-hidden bg-background">
      {BILLING_ENABLED && (
        <Script src="https://assets.lemonsqueezy.com/lemon.js" strategy="lazyOnload" />
      )}

      <div className="flex-1 overflow-y-auto px-6 sm:px-12 py-10">
        <div className="max-w-4xl mx-auto space-y-10">
          
          <header className="space-y-2 border-b border-border/40 pb-6">
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight text-foreground">Billing & Subscriptions</h1>
              <Badge tone="primary" className="normal-case">
                Lemon Squeezy Direct Billing
              </Badge>
            </div>
            <p className="text-secondary text-sm">
              Manage your subscription plan, usage entitlements, and Lemon Squeezy billing portal.
            </p>
          </header>

          {!BILLING_ENABLED && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <p>
                Paid checkout is not configured on this deployment yet. Your workspace stays on the free tier;
                contact <a className="underline font-semibold" href="mailto:sales@metis.ai">sales@metis.ai</a> for an upgrade.
              </p>
            </div>
          )}

          {isError && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-500">
              Usage and plan limits could not be loaded. Billing actions are still available below.
            </div>
          )}

          {/* Active Subscription Overview Card */}
          <div className="rounded-2xl border border-primary/30 bg-primary/[0.03] p-8 space-y-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-secondary">Active Subscription</span>
                <div className="flex items-center gap-3">
                  <h2 className="text-3xl font-black text-foreground uppercase italic">
                    {isLoading ? "Loading…" : `${currentTier} Plan`}
                  </h2>
                  <Badge tone={getBadgeTone(currentTier)} className="uppercase">
                    {currentTier === "starter" ? "Free Tier ($0/mo)" : "Active"}
                  </Badge>
                </div>
              </div>

              <a
                href="https://metis.lemonsqueezy.com/billing"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 text-xs font-bold px-4 py-2.5 rounded-xl border border-border/80 bg-card hover:bg-secondary/10 text-foreground transition-all shadow-sm self-start sm:self-auto"
              >
                <ExternalLink className="h-4 w-4" /> Lemon Squeezy Customer Portal
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-border/40 text-xs">
              {isLoading ? (
                <div className="col-span-3 flex items-center gap-2 text-secondary">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading entitlements…
                </div>
              ) : features.length === 0 ? (
                <p className="col-span-3 text-secondary">No entitlement data is recorded for this organization.</p>
              ) : (
                features.map((feature) => (
                  <div key={feature.feature}>
                    <span className="text-secondary font-semibold uppercase tracking-wider text-[10px]">
                      {FEATURE_LABELS[feature.feature] ?? feature.feature.replace(/_/g, " ")}
                    </span>
                    <p className="text-lg font-black text-foreground mt-0.5">
                      {feature.type === "boolean"
                        ? feature.allowed
                          ? "Included"
                          : "Not included"
                        : feature.limit != null
                          ? `${feature.current ?? 0} / ${feature.limit}`
                          : "—"}
                    </p>
                    {feature.warning && (
                      <p className="mt-0.5 text-[10px] font-semibold uppercase text-amber-500">
                        {feature.exceeded ? "Limit reached" : "Approaching limit"}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Tier Upgrades */}
          <div className="space-y-6">
            <h3 className="text-xl font-bold text-foreground">Available Upgrade Tiers</h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              {/* Pro Tier ($7/mo) */}
              <div className="rounded-2xl border border-primary/50 bg-card p-6 space-y-6 shadow-md hover:border-primary transition-all flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xl font-black uppercase italic text-foreground">Pro Tier</h4>
                    <Badge tone="primary">MOST POPULAR</Badge>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-black text-foreground">$7</span>
                    <span className="text-xs text-secondary font-semibold">/month</span>
                  </div>
                  <p className="text-xs text-secondary">For solo architects who need more projects and run history.</p>
                  
                  <ul className="space-y-2 text-xs text-foreground/90 pt-2 border-t border-border/40">
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 text-primary shrink-0" /> 5 team seats</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 text-primary shrink-0" /> 100 projects</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 text-primary shrink-0" /> 100 runs per project</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 text-primary shrink-0" /> Knowledge search</li>
                  </ul>
                </div>

                <Button
                  onClick={() => handleUpgrade("pro")}
                  disabled={!BILLING_ENABLED || loadingTier === "pro" || currentTier === "pro"}
                  className="w-full font-bold text-xs py-2.5 rounded-xl inline-flex items-center justify-center gap-2"
                >
                  {loadingTier === "pro" ? <Loader2 className="h-4 w-4 animate-spin" /> : currentTier === "pro" ? "Current Plan" : "Upgrade to Pro ($7/mo)"}
                </Button>
              </div>

              {/* Team Tier ($25/mo) */}
              <div className="rounded-2xl border border-border/60 bg-card p-6 space-y-6 shadow-sm hover:border-border transition-all flex flex-col justify-between">
                <div className="space-y-3">
                  <h4 className="text-xl font-black uppercase italic text-foreground">Team Tier</h4>
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-black text-foreground">$25</span>
                    <span className="text-xs text-secondary font-semibold">/month</span>
                  </div>
                  <p className="text-xs text-secondary">For architecture teams that need shared capacity and governance.</p>
                  
                  <ul className="space-y-2 text-xs text-foreground/90 pt-2 border-t border-border/40">
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 text-green-500 shrink-0" /> 15 team seats</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 text-green-500 shrink-0" /> 500 projects</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 text-green-500 shrink-0" /> 500 runs per project</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 text-green-500 shrink-0" /> Governance controls</li>
                  </ul>
                </div>

                <Button
                  onClick={() => handleUpgrade("team")}
                  disabled={!BILLING_ENABLED || loadingTier === "team" || currentTier === "team"}
                  variant="outline"
                  className="w-full font-bold text-xs py-2.5 rounded-xl inline-flex items-center justify-center gap-2"
                >
                  {loadingTier === "team" ? <Loader2 className="h-4 w-4 animate-spin" /> : currentTier === "team" ? "Current Plan" : "Upgrade to Team ($25/mo)"}
                </Button>
              </div>

              {/* Enterprise Tier ($60/mo) */}
              <div className="rounded-2xl border border-border/60 bg-card p-6 space-y-6 shadow-sm hover:border-border transition-all flex flex-col justify-between">
                <div className="space-y-3">
                  <h4 className="text-xl font-black uppercase italic text-foreground">Enterprise</h4>
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-black text-foreground">$60</span>
                    <span className="text-xs text-secondary font-semibold">/month</span>
                  </div>
                  <p className="text-xs text-secondary">For large organizations needing SSO and long audit retention.</p>
                  
                  <ul className="space-y-2 text-xs text-foreground/90 pt-2 border-t border-border/40">
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 text-green-500 shrink-0" /> 10,000 seats and projects</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 text-green-500 shrink-0" /> SSO / SAML</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 text-green-500 shrink-0" /> 7-year audit retention</li>
                  </ul>
                </div>

                <Button
                  onClick={() => handleUpgrade("enterprise")}
                  variant="outline"
                  className="w-full font-bold text-xs py-2.5 rounded-xl inline-flex items-center justify-center gap-2"
                >
                  Contact Sales ($60/mo)
                </Button>
              </div>

            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
