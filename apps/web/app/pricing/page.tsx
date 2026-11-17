"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Loader2, Minus, QrCode } from "lucide-react";
import Script from "next/script";

import { PageHeader, Reveal, SectionHeading } from "@/components/editorial";
import { Button } from "@/components/ui";
import { fetchClient } from "@/lib/api/client";
import { useTheme } from "@/lib/theme-context";

const BILLING_ENABLED = process.env.NEXT_PUBLIC_ENABLE_BILLING === "true";
const SALES_EMAIL = "sales@metis.ai";

type CurrencyCode = "USD" | "EUR" | "INR";

const CURRENCY_PRICES: Record<CurrencyCode, Record<"starter" | "pro" | "team" | "enterprise", string>> = {
  USD: { starter: "$0", pro: "$9", team: "$29", enterprise: "Custom" },
  EUR: { starter: "€0", pro: "€8", team: "€27", enterprise: "Custom" },
  INR: { starter: "₹0", pro: "₹665", team: "₹2,375", enterprise: "Custom" },
};

type Plan = {
  name: string;
  index: string;
  tier: "starter" | "pro" | "team" | "enterprise";
  price: string;
  period: string;
  description: string;
  cta: string;
  highlight?: boolean;
  features: string[];
};

const PLANS: Plan[] = [
  {
    name: "Starter",
    index: "01",
    tier: "starter",
    price: "₹0",
    period: "forever",
    description: "For open-source builders, students, and hackathons.",
    cta: "Start free",
    features: [
      "1 member",
      "10 projects",
      "5 workflow runs per project",
      "Deterministic and BYOK providers",
      "Threat models, ADRs, and cost estimates",
      "PDF, Markdown, JSON, and Terraform artifacts",
    ],
  },
  {
    name: "Pro",
    index: "02",
    tier: "pro",
    price: "₹665",
    period: "/month",
    description: "For solo architects and freelancers.",
    cta: "Upgrade to Pro",
    highlight: true,
    features: [
      "5 members",
      "100 projects",
      "100 workflow runs per project",
      "Everything in Starter",
      "Organization knowledge search",
      "90-day audit retention",
    ],
  },
  {
    name: "Team",
    index: "03",
    tier: "team",
    price: "₹2,375",
    period: "/month",
    description: "For teams that need shared review and governance.",
    cta: "Upgrade to Team",
    features: [
      "15 members",
      "500 projects",
      "500 workflow runs per project",
      "Everything in Pro",
      "Governance dashboard and review workflow",
      "180-day audit retention",
    ],
  },
  {
    name: "Enterprise",
    index: "04",
    tier: "enterprise",
    price: "Custom",
    period: "",
    description: "For large organizations with long retention requirements.",
    cta: "Contact sales",
    features: [
      "Up to 10,000 members",
      "Up to 10,000 projects",
      "Up to 10,000 runs per project",
      "Everything in Team",
      "7-year audit retention",
      "Onboarding and deployment support",
    ],
  },
];

const COMPARISON: Array<{
  name: string;
  starter: string | boolean;
  pro: string | boolean;
  team: string | boolean;
  enterprise: string | boolean;
}> = [
  {
    name: "Members",
    starter: "1",
    pro: "5",
    team: "15",
    enterprise: "10,000",
  },
  {
    name: "Projects",
    starter: "10",
    pro: "100",
    team: "500",
    enterprise: "10,000",
  },
  {
    name: "Runs per project",
    starter: "5",
    pro: "100",
    team: "500",
    enterprise: "10,000",
  },
  {
    name: "Deterministic and BYOK providers",
    starter: true,
    pro: true,
    team: true,
    enterprise: true,
  },
  {
    name: "Architecture, threat, ADR, and cost outputs",
    starter: true,
    pro: true,
    team: true,
    enterprise: true,
  },
  {
    name: "PDF, Markdown, JSON, and Terraform artifacts",
    starter: true,
    pro: true,
    team: true,
    enterprise: true,
  },
  {
    name: "Knowledge search",
    starter: false,
    pro: true,
    team: true,
    enterprise: true,
  },
  {
    name: "Governance reviews",
    starter: false,
    pro: false,
    team: true,
    enterprise: true,
  },
  {
    name: "Audit log retention",
    starter: "30 days",
    pro: "90 days",
    team: "180 days",
    enterprise: "7 years",
  },
  {
    name: "Guardian drift scans",
    starter: true,
    pro: true,
    team: true,
    enterprise: true,
  },
];

const INCLUDED = [
  {
    title: "Architecture pipeline",
    body: "Turn a brief or uploaded document into requirements, services, patterns, risks, compliance mappings, and a delivery plan.",
  },
  {
    title: "Review outputs",
    body: "Every run produces threat models, ADRs, and cost estimates that can be reviewed alongside the architecture.",
  },
  {
    title: "Artifact exports",
    body: "Download the generated report as PDF, Markdown, JSON, Terraform, and a complete zip bundle.",
  },
  {
    title: "Provider choice",
    body: "Run deterministically without a key, or connect OpenAI, Anthropic, Gemini, Ollama, or an OpenAI-compatible endpoint.",
  },
];

function ComparisonCell({ value }: { value: string | boolean }) {
  if (typeof value === "string") {
    return <span className="text-sm font-medium tabular-nums text-foreground/80">{value}</span>;
  }
  return value ? (
    <span className="mx-auto flex h-5 w-5 items-center justify-center rounded-full bg-accent/10">
      <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
    </span>
  ) : (
    <Minus className="mx-auto h-3.5 w-3.5 text-secondary/30" />
  );
}

export default function PricingPage() {
  const { user } = useTheme();
  const [loadingTier, setLoadingTier] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [currency, setCurrency] = useState<CurrencyCode>("USD");
  const [inlineUpiTier, setInlineUpiTier] = useState<"pro" | "team">("pro");
  const [inlineUpi, setInlineUpi] = useState<{
    mode: string;
    configured?: boolean;
    tier?: string;
    amount_inr?: number;
    merchant_name?: string;
    payee_masked?: string;
    tx_ref?: string;
    upi_intent_url?: string;
    qr_data_url?: string;
  } | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("metis_currency");
      if (saved === "USD" || saved === "EUR" || saved === "INR") {
        setCurrency(saved);
      }
    } catch {
      // Ignore storage failures.
    }
  }, []);

  useEffect(() => {
    if (!user || BILLING_ENABLED) {
      setInlineUpi(null);
      return;
    }
    let cancelled = false;
    fetchClient(`/pricing/upi/session?tier=${inlineUpiTier}`)
      .then((res) => {
        if (!cancelled && res?.mode === "upi" && res?.configured) {
          setInlineUpi(res);
        } else if (!cancelled) {
          setInlineUpi(null);
        }
      })
      .catch(() => {
        if (!cancelled) setInlineUpi(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user, inlineUpiTier]);

  const updateCurrency = (code: CurrencyCode) => {
    setCurrency(code);
    try {
      window.localStorage.setItem("metis_currency", code);
    } catch {
      // Ignore storage failures.
    }
  };

  const handleSelect = async (plan: Plan) => {
    setCheckoutError(null);

    if (plan.tier === "enterprise") {
      window.location.href = `mailto:${SALES_EMAIL}?subject=Enterprise%20plan%20inquiry`;
      return;
    }

    if (plan.tier === "starter") {
      window.location.href = user ? "/" : "/login";
      return;
    }

    if (!user) {
      window.location.href = "/login";
      return;
    }

    setLoadingTier(plan.tier);
    try {
      const data = await fetchClient(`/pricing/checkout?tier=${plan.tier}`);
      if (!data.checkout_url) {
        throw new Error("Checkout did not return a URL. Contact support if this continues.");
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

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      {BILLING_ENABLED && <Script src="https://assets.lemonsqueezy.com/lemon.js" strategy="lazyOnload" />}

      <div className="mx-auto max-w-6xl space-y-14 px-5 py-10 lg:px-8 lg:py-16">
        <PageHeader
          index="01"
          kicker="Pricing"
          title={
            <>
              Access, <em className="text-primary">priced plainly.</em>
            </>
          }
          description="Start free, then upgrade when your team needs more projects, runs, or governance. Provider usage is billed by your provider; Metis charges for the workspace."
          meta={`${currency} · MONTHLY`}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-secondary">
            Global checkout via Lemon Squeezy with automatic regional currency &amp; VAT/GST handling.
          </p>
          <div className="inline-flex rounded-full border border-border bg-surface p-1" role="group" aria-label="Display currency">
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
        </div>

        {!BILLING_ENABLED && inlineUpi?.configured && inlineUpi.qr_data_url ? (
          <section className="rounded-2xl border border-primary/30 bg-surface p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-6">
              <div className="max-w-lg space-y-3">
                <div className="flex items-center gap-2 text-primary">
                  <QrCode className="h-4 w-4" />
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider">
                    Direct UPI QR Checkout (Active)
                  </span>
                </div>
                <h2 className="font-display text-2xl text-foreground">
                  Scan to upgrade your workspace via UPI
                </h2>
                <p className="text-xs leading-relaxed text-secondary">
                  Lemon Squeezy online checkout is paused pending store verification. Scan this dynamic UPI QR with GPay, PhonePe, or Paytm, then enter your 12-digit UTR in{" "}
                  <Link href={`/settings/billing?upi_checkout=${inlineUpiTier}`} className="font-semibold text-primary underline">
                    Billing Settings
                  </Link>
                  .
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {(["pro", "team"] as const).map((tierKey) => (
                    <button
                      key={tierKey}
                      type="button"
                      onClick={() => setInlineUpiTier(tierKey)}
                      className={`rounded-full border px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                        inlineUpiTier === tierKey
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-secondary hover:text-foreground"
                      }`}
                    >
                      {tierKey === "pro" ? "Pro · ₹665/mo" : "Team · ₹2,375/mo"}
                    </button>
                  ))}
                  {inlineUpi.upi_intent_url && (
                    <a
                      href={inlineUpi.upi_intent_url}
                      className="rounded-full border border-border px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary"
                    >
                      Open UPI App
                    </a>
                  )}
                </div>
                <p className="font-mono text-[11px] text-secondary">
                  Payee: {inlineUpi.merchant_name} ({inlineUpi.payee_masked}) · Ref: {inlineUpi.tx_ref}
                </p>
              </div>

              <div className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-white p-3 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={inlineUpi.qr_data_url}
                  alt={`UPI QR code for ${inlineUpiTier} plan`}
                  className="h-40 w-40"
                />
                <span className="font-mono text-[11px] font-semibold text-zinc-900">
                  ₹{inlineUpi.amount_inr} INR
                </span>
              </div>
            </div>
          </section>
        ) : !BILLING_ENABLED && !user ? (
          <div className="rounded-xl border border-border bg-surface px-4 py-3 text-[13px] leading-relaxed text-secondary">
            Direct UPI QR checkout is active for signed-in workspaces while Lemon Squeezy completes verification.{" "}
            <Link href="/login" className="font-semibold text-primary underline">
              Sign in or open the Demo workspace
            </Link>{" "}
            to display your scan-to-pay QR code.
          </div>
        ) : null}

        {checkoutError && (
          <div className="rounded-xl border border-primary/25 bg-primary/[0.05] px-4 py-3 text-[13px] leading-relaxed text-primary">
            {checkoutError}
          </div>
        )}

        <section id="plans" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {PLANS.map((plan) => {
            const isPending = loadingTier === plan.tier;

            return (
              <div
                key={plan.name}
                className={`relative flex flex-col rounded-2xl border bg-surface p-6 transition-all duration-300 ${
                  plan.highlight
                    ? "border-primary/35 shadow-card-hover ring-1 ring-primary/15"
                    : "border-border shadow-card hover:border-foreground/15 hover:shadow-card-hover"
                }`}
              >
                {plan.highlight ? (
                  <span className="absolute -top-3 left-6 rounded-full bg-primary px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-primary-foreground shadow-button">
                    Most popular
                  </span>
                ) : null}

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-secondary">
                    {plan.name}
                  </span>
                  <span className="font-mono text-[10px] text-secondary/60">{plan.index}</span>
                </div>
                <p className="mt-3 min-h-10 text-[13px] leading-relaxed text-secondary">{plan.description}</p>

                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="font-display text-[2.6rem] leading-none tracking-[-0.04em] text-foreground">
                    {CURRENCY_PRICES[currency][plan.tier]}
                  </span>
                  {plan.period && (
                    <span className="text-[11px] font-medium text-secondary">{plan.period}</span>
                  )}
                </div>

                <Button
                  onClick={() => handleSelect(plan)}
                  disabled={isPending}
                  variant={plan.highlight ? "primary" : "outline"}
                  className="mt-5 w-full"
                >
                  {isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                  {plan.cta}
                </Button>

                <div className="mt-6 border-t border-border pt-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-secondary">
                    What’s included
                  </p>
                  <ul className="mt-3 space-y-2.5">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-foreground">
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent/10">
                          <Check className="h-2.5 w-2.5 text-accent" strokeWidth={3} />
                        </span>
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </section>

        <Reveal>
          <section className="space-y-5">
            <SectionHeading index="02" title="Compare plans" meta="Feature ledger" />
            <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border bg-background/60">
                      <th className="p-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-secondary">Feature</th>
                      <th className="p-4 text-center text-[11px] font-semibold uppercase tracking-[0.08em] text-secondary">Starter</th>
                      <th className="p-4 text-center text-[11px] font-semibold uppercase tracking-[0.08em] text-primary">Pro</th>
                      <th className="p-4 text-center text-[11px] font-semibold uppercase tracking-[0.08em] text-secondary">Team</th>
                      <th className="p-4 text-center text-[11px] font-semibold uppercase tracking-[0.08em] text-secondary">Enterprise</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {COMPARISON.map((row) => (
                      <tr key={row.name} className="transition-colors hover:bg-background/50">
                        <td className="p-4 text-[13px] font-medium text-foreground">{row.name}</td>
                        <td className="p-4 text-center">
                          <ComparisonCell value={row.starter} />
                        </td>
                        <td className="bg-primary/[0.035] p-4 text-center">
                          <ComparisonCell value={row.pro} />
                        </td>
                        <td className="p-4 text-center">
                          <ComparisonCell value={row.team} />
                        </td>
                        <td className="p-4 text-center">
                          <ComparisonCell value={row.enterprise} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="text-[12px] leading-relaxed text-secondary">
              Limits are enforced by the API. Guardian drift scans run on demand from the workspace in every plan.
            </p>
          </section>
        </Reveal>

        <Reveal>
          <section className="space-y-5">
            <SectionHeading index="03" title="Every plan includes" meta="Baseline" />
            <div className="grid gap-4 md:grid-cols-2">
              {INCLUDED.map((item, index) => (
                <div key={item.title} className="rounded-2xl border border-border bg-surface p-6 shadow-card">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 font-mono text-[10px] font-semibold text-primary">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <h3 className="font-display text-lg leading-tight text-foreground">{item.title}</h3>
                  </div>
                  <p className="mt-3 text-[13px] leading-relaxed text-secondary">{item.body}</p>
                </div>
              ))}
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section className="rounded-2xl border border-border bg-surface p-6 shadow-card lg:p-8">
            <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
              <div>
                <p className="eyebrow">04 / Billing</p>
                <h2 className="mt-3 font-display text-3xl leading-tight text-foreground">How billing works</h2>
              </div>
              <div className="space-y-3 text-[13px] leading-relaxed text-secondary">
                <p>
                  Paid plans renew monthly in your local currency through Lemon Squeezy (Merchant of Record), which
                  calculates VAT, GST, and sales tax automatically at checkout. You can cancel from the billing portal,
                  and the workspace returns to Starter limits at the end of the billing period.
                </p>
                <p>
                  LLM usage is not included. With BYOK, requests go to your provider account at their published rates. The
                  deterministic provider needs no key and incurs no model cost.
                </p>
                <p>
                  Questions about an invoice, GDPR data export, or Enterprise SLA?{" "}
                  <a href={`mailto:${SALES_EMAIL}`} className="link-underline font-medium text-primary">
                    Contact sales
                  </a>
                  {" · "}
                  <Link href="/privacy" className="link-underline font-medium text-foreground">
                    Privacy Policy
                  </Link>
                  {" · "}
                  <Link href="/terms" className="link-underline font-medium text-foreground">
                    Terms of Service
                  </Link>
                  .
                </p>
              </div>
            </div>
          </section>
        </Reveal>
      </div>
    </div>
  );
}
