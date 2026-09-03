"use client";

import React, { useState, useEffect } from "react";
import { CheckCircle2, XCircle, Loader2, ArrowRight } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import Link from "next/link";
import Script from "next/script";
import { fetchClient } from "@/lib/api/client";

// Billing is enabled by default. Set NEXT_PUBLIC_ENABLE_BILLING=false in
// Vercel / .env.local to hide paid checkout flows before Lemon Squeezy is
// configured. All other features (pipelines, snapshots, badges, etc.) work
// regardless of this flag.
const BILLING_ENABLED = process.env.NEXT_PUBLIC_ENABLE_BILLING !== "false";

export default function PricingPage() {
  const [isAnnual, setIsAnnual] = useState(false);
  const [loadingTier, setLoadingTier] = useState<string | null>(null);

  useEffect(() => {
    if (BILLING_ENABLED && typeof window !== "undefined" && (window as any).createLemonSqueezy) {
      (window as any).createLemonSqueezy();
    }
  }, []);

  const handleCheckout = async (tierName: string) => {
    const normalized = tierName.toLowerCase().trim();
    if (normalized === "free") {
      window.location.href = "/login";
      return;
    }

    if (!BILLING_ENABLED) {
      window.location.href = "/login";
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
      console.error("Checkout generation failed:", err);
      alert("Failed to initiate checkout session. Please try again.");
    } finally {
      setLoadingTier(null);
    }
  };

  const tiers = [
    {
      name: "Free",
      price: "$0",
      period: "forever",
      description: "For open-source builders, students, and hackathons.",
      target: "Individuals & Students",
      seats: "1 Seat",
      cta: "Start Free",
      ctaVariant: "outline" as const,
      highlight: false,
      features: [
        "10 Monte Carlo cost runs / mo",
        "Guardian (Manual trigger only)",
        "1 Live Collab seat",
        "Deterministic + BYOK LLM support",
        "Standard Metisfile exports",
        "Community support",
      ],
    },
    {
      name: "Pro",
      price: isAnnual ? "$5" : "$7",
      period: "/month",
      description: "For solo architects, freelancers, and students.",
      target: "Solo Architects & Freelancers",
      seats: "5 Team Seats",
      cta: "Start Pro ($7/mo)",
      ctaVariant: "primary" as const,
      highlight: true,
      badge: "IMPULSE BUY — MOST POPULAR",
      features: [
        "Unlimited Monte Carlo runs",
        "Daily Guardian drift scans",
        "5 Live Collab seats",
        "Bring Your Own Key (BYOK)",
        "Priority 24h email support",
        "Full HCL, ADR & PDF exports",
      ],
    },
    {
      name: "Team",
      price: isAnnual ? "$20" : "$25",
      period: "/month",
      description: "For small to medium teams (up to 15 users).",
      target: "Teams up to 15 users",
      seats: "15 Team Seats",
      cta: "Start Team ($25/mo)",
      ctaVariant: "outline" as const,
      highlight: false,
      features: [
        "Unlimited Monte Carlo runs",
        "Hourly Realtime Guardian scans",
        "15 Live Collab seats",
        "Slack Webhook & Manual PR approvals",
        "Priority 12h support",
        "Audit trail & organizational telemetry",
      ],
    },
    {
      name: "Enterprise",
      price: isAnnual ? "$50" : "$60",
      period: "/month",
      description: "For large orgs, banks, FAANG, and regulated teams.",
      target: "Enterprise & Regulated Orgs",
      seats: "Unlimited Seats",
      cta: "Start Enterprise ($60/mo)",
      ctaVariant: "outline" as const,
      highlight: false,
      features: [
        "Unlimited seats & projects",
        "Sentinel VPC Agent (Air-gapped)",
        "Continuous Guardian monitoring",
        "SSO / SAML authentication",
        "1h SLA & dedicated Slack channel",
        "Custom compliance scorecards",
      ],
    },
  ];

  const comparisonFeatures = [
    {
      name: "Monte Carlo Cost Runs",
      free: "10 / month",
      pro: "Unlimited",
      team: "Unlimited",
      enterprise: "Unlimited",
    },
    {
      name: "Guardian Drift Detection",
      free: "Manual Only",
      pro: "Daily",
      team: "Realtime (Hourly)",
      enterprise: "Realtime (Continuous)",
    },
    {
      name: "Live Collab Seats",
      free: "1",
      pro: "5",
      team: "15",
      enterprise: "Unlimited",
    },
    {
      name: "Manual Approval (Slack / UI)",
      free: false,
      pro: false,
      team: true,
      enterprise: true,
    },
    {
      name: "Sentinel VPC Agent (Air-Gapped)",
      free: false,
      pro: false,
      team: false,
      enterprise: true,
    },
    {
      name: "SSO / SAML Integration",
      free: false,
      pro: false,
      team: false,
      enterprise: true,
    },
    {
      name: "Priority Support SLA",
      free: "Community",
      pro: "24h Response",
      team: "12h Response",
      enterprise: "1h Response",
    },
    {
      name: "Metisfile & HCL Exports",
      free: true,
      pro: true,
      team: true,
      enterprise: "✅ (With Audit Lineage)",
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-background p-6 sm:p-12 custom-scrollbar">
      {/* Lemon Squeezy Embed Script — only loaded when billing is active */}
      {BILLING_ENABLED && (
        <Script src="https://assets.lemonsqueezy.com/lemon.js" strategy="lazyOnload" />
      )}

      <div className="max-w-7xl mx-auto space-y-16">
        
        {/* Header Section */}
        <header className="text-center space-y-6 max-w-3xl mx-auto">
          <Badge tone="primary" className="rounded-full px-4 py-1.5 text-xs font-bold tracking-widest uppercase">
            Volume Disruption Pricing — From $7/mo
          </Badge>

          <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-foreground uppercase italic leading-tight">
            Enterprise AI Engineering. <br />
            <span className="text-primary">At Impulse-Buy Prices.</span>
          </h1>

          <p className="text-base sm:text-lg text-secondary leading-relaxed font-medium">
            Stop paying for AI tokens. Pay for intelligence that prevents cloud disasters. From <strong className="text-foreground font-black">$7/month</strong>, with no hidden usage fees.
          </p>

          {/* Billing Interval Toggle */}
          <div className="inline-flex items-center gap-3 p-1.5 rounded-full border border-border/60 bg-card shadow-sm">
            <button
              onClick={() => setIsAnnual(false)}
              className={`px-5 py-2 rounded-full text-xs font-bold transition-all ${
                !isAnnual ? "bg-primary text-white shadow-md" : "text-secondary hover:text-foreground"
              }`}
            >
              Monthly Billing
            </button>
            <button
              onClick={() => setIsAnnual(true)}
              className={`px-5 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 ${
                isAnnual ? "bg-primary text-white shadow-md" : "text-secondary hover:text-foreground"
              }`}
            >
              <span>Annual Billing</span>
              <span className="bg-green-500/20 text-green-600 dark:text-green-400 text-[10px] px-2 py-0.5 rounded-full font-black uppercase">
                Save 30% ($5/mo Pro)
              </span>
            </button>
          </div>
        </header>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {tiers.map((tier) => (
            <div
              key={tier.name}
              className={`p-8 rounded-[2rem] border flex flex-col justify-between relative transition-all duration-300 ${
                tier.highlight
                  ? "border-primary shadow-2xl shadow-primary/20 bg-primary/[0.04] dark:bg-primary/[0.08] ring-2 ring-primary/50 scale-[1.02]"
                  : "border-border/60 bg-card hover:border-border"
              }`}
            >
              {tier.badge && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-primary text-white text-[10px] font-black uppercase tracking-widest px-4 py-1 rounded-full shadow-lg whitespace-nowrap">
                  {tier.badge}
                </div>
              )}

              <div className="space-y-6">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-2xl font-black uppercase italic text-foreground">{tier.name}</h3>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-secondary bg-secondary/10 px-2.5 py-1 rounded-md">
                      {tier.seats}
                    </span>
                  </div>
                  <p className="text-xs text-secondary mt-2 min-h-[36px]">{tier.description}</p>
                </div>

                <div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-5xl font-black tracking-tight text-foreground">{tier.price}</span>
                    <span className="text-xs text-secondary font-semibold">{tier.period}</span>
                  </div>
                  {isAnnual && tier.price !== "$0" && (
                    <p className="text-[10px] text-green-600 font-bold mt-1">
                      Billed annually (${parseInt(tier.price.replace("$", "")) * 12}/yr)
                    </p>
                  )}
                </div>

                <Button
                  onClick={() => handleCheckout(tier.name)}
                  disabled={loadingTier === tier.name}
                  variant={tier.ctaVariant}
                  className="w-full rounded-xl font-bold py-3 text-sm shadow-sm inline-flex items-center justify-center gap-2"
                >
                  {loadingTier === tier.name ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : !BILLING_ENABLED && tier.name !== "Free" ? (
                    "Get Started →"
                  ) : (
                    tier.cta
                  )}
                </Button>

                <div className="space-y-3 pt-4 border-t border-border/40">
                  <p className="text-[10px] font-black uppercase tracking-wider text-secondary/60">What's included:</p>
                  {tier.features.map((feature) => (
                    <div key={feature} className="flex items-start gap-2.5 text-xs text-foreground/90 font-medium">
                      <CheckCircle2 className={`h-4 w-4 shrink-0 mt-0.5 ${tier.highlight ? "text-primary" : "text-green-500"}`} />
                      <span>{feature}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* The "Why so cheap?" Box */}
        <div className="rounded-[2.5rem] border border-primary/20 bg-primary/[0.03] p-8 sm:p-12 shadow-sm space-y-8">
          <div className="max-w-3xl space-y-3">
            <Badge tone="warm" className="normal-case font-bold">BYOK Advantage</Badge>
            <h2 className="text-3xl font-black tracking-tight text-foreground uppercase italic">
              Why is Metis only $7/month?
            </h2>
            <p className="text-sm text-secondary leading-relaxed font-medium">
              Most AI tools mark up tokens by 300% to charge $50–$99/month. Metis doesn't sell tokens—you bring your own API key (BYOK). Since our platform costs are purely infrastructure and validation, we pass those savings directly to you.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div className="p-6 rounded-2xl border border-red-500/20 bg-red-500/5 space-y-3">
              <h4 className="text-sm font-bold text-red-600 dark:text-red-400 uppercase tracking-wider flex items-center gap-2">
                <XCircle className="h-4 w-4" /> Traditional AI Workspaces ($49 - $99/mo)
              </h4>
              <ul className="text-xs text-secondary space-y-2">
                <li>• Includes $10 worth of AI tokens with an 80%+ markup</li>
                <li>• 1 User seat per license</li>
                <li>• Static diagrams without live multi-agent debate</li>
                <li>• Opaque usage throttling and token limits</li>
              </ul>
            </div>

            <div className="p-6 rounded-2xl border border-green-500/20 bg-green-500/5 space-y-3">
              <h4 className="text-sm font-bold text-green-600 dark:text-green-400 uppercase tracking-wider flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" /> Metis Pro ($7/mo)
              </h4>
              <ul className="text-xs text-foreground/90 font-medium space-y-2">
                <li>• Zero token markup (Pay exact API rates directly to OpenAI/Anthropic/Gemini)</li>
                <li>• Includes 5 Team Seats per subscription</li>
                <li>• Interactive React Flow Canvas + Live Virtual Boardroom debate</li>
                <li>• Unlimited Monte Carlo cost simulations & daily Guardian scans</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Feature Comparison Table */}
        <div className="space-y-6">
          <div className="text-center space-y-2">
            <h2 className="text-3xl font-black uppercase italic text-foreground">Detailed Feature Comparison</h2>
            <p className="text-xs text-secondary">Compare features across all Metis tiers.</p>
          </div>

          <div className="rounded-2xl border border-border/60 bg-card overflow-x-auto shadow-sm">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-secondary/5 border-b border-border/60 text-xs uppercase font-semibold text-secondary">
                  <th className="p-4 sm:p-6">Feature</th>
                  <th className="p-4 sm:p-6 text-center">Free ($0)</th>
                  <th className="p-4 sm:p-6 text-center text-primary font-bold bg-primary/5">Pro ($7)</th>
                  <th className="p-4 sm:p-6 text-center">Team ($25)</th>
                  <th className="p-4 sm:p-6 text-center">Enterprise ($60)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40 text-xs font-medium">
                {comparisonFeatures.map((row) => (
                  <tr key={row.name} className="hover:bg-secondary/5 transition-colors">
                    <td className="p-4 sm:p-6 font-semibold text-foreground">{row.name}</td>
                    
                    <td className="p-4 sm:p-6 text-center">
                      {typeof row.free === "boolean" ? (
                        row.free ? <CheckCircle2 className="h-4 w-4 text-green-500 mx-auto" /> : <XCircle className="h-4 w-4 text-secondary/30 mx-auto" />
                      ) : (
                        row.free
                      )}
                    </td>

                    <td className="p-4 sm:p-6 text-center font-bold bg-primary/5 text-foreground">
                      {typeof row.pro === "boolean" ? (
                        row.pro ? <CheckCircle2 className="h-4 w-4 text-primary mx-auto" /> : <XCircle className="h-4 w-4 text-secondary/30 mx-auto" />
                      ) : (
                        row.pro
                      )}
                    </td>

                    <td className="p-4 sm:p-6 text-center">
                      {typeof row.team === "boolean" ? (
                        row.team ? <CheckCircle2 className="h-4 w-4 text-green-500 mx-auto" /> : <XCircle className="h-4 w-4 text-secondary/30 mx-auto" />
                      ) : (
                        row.team
                      )}
                    </td>

                    <td className="p-4 sm:p-6 text-center">
                      {typeof row.enterprise === "boolean" ? (
                        row.enterprise ? <CheckCircle2 className="h-4 w-4 text-green-500 mx-auto" /> : <XCircle className="h-4 w-4 text-secondary/30 mx-auto" />
                      ) : (
                        row.enterprise
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Killer Pitch Footer */}
        <div className="text-center py-10 border-t border-border/40 space-y-4">
          <p className="text-xl sm:text-2xl font-bold italic text-foreground max-w-3xl mx-auto">
            "Stop paying for AI tokens. Pay for intelligence that prevents cloud disasters. From $7/month, with no hidden usage fees."
          </p>
          <Link href="/login" className="inline-block">
            <Button className="rounded-full px-8 py-3 font-bold text-sm inline-flex items-center gap-2 shadow-lg">
              <span>Start Free Now</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>

      </div>
    </div>
  );
}
