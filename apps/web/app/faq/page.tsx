import Link from "next/link";
import { HelpCircle } from "lucide-react";

const FAQS = [
  {
    q: "What is Metis?",
    a: "Metis is an AI-native solution engineering workspace. It transforms business requirements into architecture, risk models, compliance mappings, cost estimates, decision records, and delivery plans.",
  },
  {
    q: "Can I try it without an account?",
    a: "Yes. Use the Demo workspace button on the sign-in page. It signs into a seeded guest organization with sample projects and completed runs.",
  },
  {
    q: "Which model providers are supported?",
    a: "Deterministic mode works with no external key. Bring-your-own-key is supported for OpenAI, Anthropic, Gemini, Ollama, and OpenAI-compatible endpoints. Keys are encrypted at rest by the API and never returned to the browser.",
  },
  {
    q: "Is my data used to train models?",
    a: "No. Metis sends prompts only to the provider you configure and does not use your architecture data to train foundation models.",
  },
  {
    q: "Does Metis support custom compliance frameworks?",
    a: "Runs map controls to the frameworks configured in the pipeline, such as PCI-DSS, HIPAA, and SOC 2. Uploading custom compliance matrices is not yet available.",
  },
  {
    q: "Can I export the generated architectures?",
    a: "Yes. Completed runs produce a PDF report, a JSON bundle, and Markdown artifacts. Downloads are authenticated and scoped to your organization.",
  },
];

export default function FAQPage() {
  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-3xl space-y-6 px-5 py-8 lg:px-8">
        <header className="border-b border-border pb-6">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
            <HelpCircle className="h-3.5 w-3.5" />
            Help center
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Frequently asked questions</h1>
        </header>

        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {FAQS.map((faq) => (
            <details key={faq.q} className="group px-5 py-4">
              <summary className="cursor-pointer list-none text-sm font-medium text-foreground marker:hidden">
                <span className="flex items-center justify-between gap-4">
                  {faq.q}
                  <span className="text-secondary transition-transform group-open:rotate-45">+</span>
                </span>
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-secondary">{faq.a}</p>
            </details>
          ))}
        </div>

        <p className="text-sm text-secondary">
          Still need help? Open the in-app guide from any workspace page, or read the{" "}
          <Link href="/docs" className="font-medium text-primary hover:underline">
            documentation
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
