import Link from "next/link";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen overflow-y-auto bg-background px-5 py-12 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8 rounded-2xl border border-border bg-surface p-8 shadow-card">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-primary">Legal &amp; Compliance</p>
            <h1 className="mt-1 font-display text-3xl text-foreground">Privacy Policy</h1>
          </div>
          <Link href="/login" className="text-xs font-medium text-primary hover:underline">
            Back to Metis
          </Link>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-secondary">
          <h2 className="text-base font-semibold text-foreground">1. Data Controller &amp; Scope</h2>
          <p>
            Metis processes account metadata, organizational workspaces, architectural briefs, generated artifacts, and
            audit records to provide autonomous solution engineering workflows globally.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-secondary">
          <h2 className="text-base font-semibold text-foreground">2. Bring-Your-Own-Key (BYOK) &amp; Zero-Retention</h2>
          <p>
            Customer LLM API keys supplied through Provider Settings are encrypted at rest with Fernet symmetric
            encryption (<code className="font-mono text-foreground">METIS_ENCRYPTION_KEY</code>) and are never exposed back
            to the browser or logged in plaintext. Prompts are routed only to the provider you explicitly configure,
            including air-gapped local Ollama endpoints.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-secondary">
          <h2 className="text-base font-semibold text-foreground">3. GDPR, CCPA &amp; Data Portability</h2>
          <p>
            Organization administrators can export workspace records, projects, workflow outputs, and audit trails in
            machine-readable JSON at any time via{" "}
            <code className="font-mono text-foreground">GET /organizations/me/export</code>. Data deletion or privacy
            inquiries can be directed to{" "}
            <a href="mailto:privacy@metis.ai" className="text-primary hover:underline">
              privacy@metis.ai
            </a>
            .
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-secondary">
          <h2 className="text-base font-semibold text-foreground">4. Subprocessors &amp; Payments</h2>
          <p>
            Subscription billing and global tax compliance (VAT, GST, and sales tax) are processed by Lemon Squeezy as
            Merchant of Record. Payment card details are never stored on Metis servers.
          </p>
        </section>
      </div>
    </div>
  );
}
