"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Minus } from "lucide-react";
import Script from "next/script";

import { PageHeader, Reveal, SectionHeading } from "@/components/editorial";
import { Button } from "@/components/ui";
import { fetchClient } from "@/lib/api/client";
import { useTheme } from "@/lib/theme-context";

const BILLING_ENABLED = process.env.NEXT_PUBLIC_ENABLE_BILLING === "true";
const SALES_EMAIL = "sales@metis.ai";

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
    price: "$0",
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
    return <span className="font-mono text-xs text-secondary">{value}</span>;
  }
  return value ? (
    <CheckCircle2 className="mx-auto h-3.5 w-3.5 text-primary" />
  ) : (
    <Minus className="mx-auto h-3.5 w-3.5 text-secondary/30" />
  );
}

export default function PricingPage() {
  const { user } = useTheme();
  const [loadingTier, setLoadingTier] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const handleSelect = async (plan: Plan) => {
    setCheckoutError(null);

    if (plan.tier === "enterprise") {
      window.location.href = `mailto:${SALES_EMAIL}?subject=Enterprise%20plan%20inquiry`;
      return;
    }

    if (plan.tier === "starter" || !BILLING_ENABLED) {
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

      <div className="mx-auto max-w-6xl space-y-14 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="01"
          kicker="Pricing"
          title={
            <>
              Access, <em className="text-primary">priced plainly.</em>
            </>
          }
          description="Start free, then upgrade when your team needs more projects, runs, or governance. Provider usage is billed by your provider; Metis charges for the workspace."
          meta="INR · MONTHLY"
        />

        {!BILLING_ENABLED && (
          <div className="border-l-2 border-amber-500 bg-amber-500/[0.07] px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
            Online checkout is not enabled in this deployment. Your workspace stays available on its current plan.
          </div>
        )}

        {checkoutError && (
          <div className="border-l-2 border-primary bg-primary/[0.06] px-4 py-3 text-sm text-primary">{checkoutError}</div>
        )}

        <section id="plans" className="grid gap-px border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
          {PLANS.map((plan) => {
            const isPending = loadingTier === plan.tier;
            const isUnavailable = plan.tier !== "starter" && plan.tier !== "enterprise" && !BILLING_ENABLED;

            return (
              <div
                key={plan.name}
                className={`flex flex-col bg-background p-6 ${plan.highlight ? "bg-surface" : ""}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-2xs tracking-[0.18em] text-primary">{plan.index}</span>
                  <span className="eyebrow">{plan.tier === "enterprise" ? "Contract" : "Self-serve"}</span>
                </div>
                <h2 className="mt-4 font-display text-2xl text-foreground">{plan.name}</h2>
                <p className="mt-1 min-h-10 text-xs leading-relaxed text-secondary">{plan.description}</p>

                <div className="mt-5 flex items-baseline gap-1 border-y border-border py-4">
                  <span className="font-display text-4xl leading-none tracking-tight text-foreground">{plan.price}</span>
                  {plan.period && <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-secondary">{plan.period}</span>}
                </div>

                {plan.highlight && <span className="mt-4 inline-flex w-fit bg-primary px-2 py-1 font-mono text-[9px] uppercase tracking-[0.18em] text-white">Most popular</span>}

                <Button
                  onClick={() => handleSelect(plan)}
                  disabled={isPending || isUnavailable}
                  variant={plan.highlight ? "primary" : "outline"}
                  className="mt-4 w-full"
                  title={isUnavailable ? "Checkout is not enabled in this deployment" : undefined}
                >
                  {isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                  {isUnavailable ? "Checkout unavailable" : plan.cta}
                </Button>

                <ul className="mt-5 space-y-2.5 border-t border-border pt-4">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-xs leading-relaxed text-foreground">
                      <span className="mt-1.5 h-1 w-1 shrink-0 bg-primary" aria-hidden />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>

        <Reveal>
          <section className="space-y-5">
            <SectionHeading index="02" title="Compare plans" meta="Feature ledger" />
            <div className="overflow-x-auto border border-border bg-background">
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border">
                    <th className="p-4 font-mono text-[9px] font-normal uppercase tracking-[0.18em] text-secondary">Feature</th>
                    <th className="p-4 text-center font-mono text-[9px] font-normal uppercase tracking-[0.18em] text-secondary">Starter</th>
                    <th className="p-4 text-center font-mono text-[9px] font-normal uppercase tracking-[0.18em] text-primary">Pro</th>
                    <th className="p-4 text-center font-mono text-[9px] font-normal uppercase tracking-[0.18em] text-secondary">Team</th>
                    <th className="p-4 text-center font-mono text-[9px] font-normal uppercase tracking-[0.18em] text-secondary">Enterprise</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {COMPARISON.map((row) => (
                    <tr key={row.name}>
                      <td className="p-4 text-sm text-foreground">{row.name}</td>
                      <td className="p-4 text-center">
                        <ComparisonCell value={row.starter} />
                      </td>
                      <td className="bg-primary/[0.04] p-4 text-center">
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
            <p className="text-xs text-secondary">
              Limits are enforced by the API. Guardian drift scans run on demand from the workspace in every plan.
            </p>
          </section>
        </Reveal>

        <Reveal>
          <section className="space-y-5">
            <SectionHeading index="03" title="Every plan includes" meta="Baseline" />
            <div className="grid gap-px border border-border bg-border md:grid-cols-2">
              {INCLUDED.map((item) => (
                <div key={item.title} className="bg-background p-6">
                  <h3 className="font-display text-lg text-foreground">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-secondary">{item.body}</p>
                </div>
              ))}
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section className="grid gap-8 border-y border-border py-8 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <p className="eyebrow">04 / Billing</p>
              <h2 className="mt-3 font-display text-3xl leading-tight text-foreground">How billing works</h2>
            </div>
            <div className="space-y-3 text-sm leading-relaxed text-secondary">
              <p>
                Paid plans are billed monthly in INR through Lemon Squeezy. You can cancel from the billing portal, and
                the workspace returns to the Starter limits at the end of the billing period.
              </p>
              <p>
                LLM usage is not included. With BYOK, requests go to your provider account at their published rates. The
                deterministic provider needs no key and incurs no model cost.
              </p>
              <p>
                Questions about an invoice or an Enterprise deployment?{" "}
                <a href={`mailto:${SALES_EMAIL}`} className="link-underline text-primary">
                  Contact sales
                </a>
                .
              </p>
            </div>
          </section>
        </Reveal>
      </div>
    </div>
  );
}
