import Link from "next/link";

import { PageHeader, Reveal } from "@/components/editorial";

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
      <div className="mx-auto max-w-3xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="01"
          kicker="Help center"
          title={
            <>
              Frequently asked <em className="text-primary">questions.</em>
            </>
          }
          description="Short answers to the questions that come up before a design review."
          meta="Q&A / 001"
        />

        <Reveal>
          <div className="border-t border-border">
            {FAQS.map((faq, index) => (
              <details key={faq.q} className="group border-b border-border">
                <summary className="flex cursor-pointer list-none items-baseline gap-4 py-5 marker:hidden">
                  <span className="font-mono text-2xs tracking-[0.16em] text-primary">0{index + 1}</span>
                  <span className="flex-1 font-display text-lg leading-snug text-foreground transition-colors group-open:text-primary">
                    {faq.q}
                  </span>
                  <span className="font-mono text-lg leading-none text-secondary transition-transform duration-300 group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mb-5 pl-9 text-sm leading-relaxed text-secondary">{faq.a}</p>
              </details>
            ))}
          </div>
        </Reveal>

        <p className="border-t border-border pt-6 text-sm text-secondary">
          Still need help? Open the in-app guide from any workspace page, or read the{" "}
          <Link href="/docs" className="link-underline text-primary">
            documentation
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
