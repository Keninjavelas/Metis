import Link from "next/link";

export default function TermsPage() {
  return (
    <div className="min-h-screen overflow-y-auto bg-background px-5 py-12 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8 rounded-2xl border border-border bg-surface p-8 shadow-card">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-primary">Legal &amp; Commercial</p>
            <h1 className="mt-1 font-display text-3xl text-foreground">Terms of Service</h1>
          </div>
          <Link href="/login" className="text-xs font-medium text-primary hover:underline">
            Back to Metis
          </Link>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-secondary">
          <h2 className="text-base font-semibold text-foreground">1. Service &amp; License</h2>
          <p>
            Metis provides AI-assisted architecture design, compliance scoring, Monte Carlo cost modeling, and
            Terraform remediation workflows. Customers retain full ownership of all uploaded briefs, generated
            diagrams, ADRs, and Infrastructure-as-Code artifacts.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-secondary">
          <h2 className="text-base font-semibold text-foreground">2. Engineering Verification Responsibility</h2>
          <p>
            Generated Terraform configurations, security scorecards, and cost projections are validated against
            configured rules and <code className="font-mono text-foreground">terraform validate</code>, but customers
            remain responsible for reviewing Terraform plans and IAM changes before applying infrastructure in
            production environments.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-secondary">
          <h2 className="text-base font-semibold text-foreground">3. Subscriptions, Taxes &amp; Cancellation</h2>
          <p>
            Paid plans renew monthly through Lemon Squeezy (Merchant of Record), which handles multi-currency billing and
            regional VAT/GST/sales tax calculation automatically. Workspaces can cancel at any time and keep paid
            entitlements through the active billing period.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-secondary">
          <h2 className="text-base font-semibold text-foreground">4. Contact</h2>
          <p>
            Commercial and enterprise SLA inquiries:{" "}
            <a href="mailto:sales@metis.ai" className="text-primary hover:underline">
              sales@metis.ai
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
