import Link from "next/link";
import {
  BookOpen,
  Boxes,
  FileStack,
  KeyRound,
  ShieldCheck,
  ShieldHalf,
  ArrowUpRight,
} from "lucide-react";

import { PageHeader, Reveal } from "@/components/editorial";

const GUIDES = [
  {
    icon: BookOpen,
    title: "Create your first project",
    body: "Start from a business brief or upload a PDF, DOCX, Markdown, or text file. Requirements are extracted and traced through every downstream stage.",
    href: "/?new=1",
    action: "New project",
    index: "01",
  },
  {
    icon: Boxes,
    title: "Review the architecture",
    body: "Open a project workspace to inspect requirements, patterns, services, risks, compliance mappings, cost estimates, ADRs, and artifacts.",
    href: "/projects",
    action: "Open projects",
    index: "02",
  },
  {
    icon: ShieldHalf,
    title: "Model threats and controls",
    body: "Threat inventory is aggregated across projects with likelihood and impact, mapped to STRIDE and OWASP categories.",
    href: "/threat-models",
    action: "Threat models",
    index: "03",
  },
  {
    icon: FileStack,
    title: "Export artifacts",
    body: "Each completed run writes a PDF report, a JSON bundle, and Markdown outputs. Downloads use your authenticated session.",
    href: "/projects",
    action: "Browse artifacts",
    index: "04",
  },
  {
    icon: KeyRound,
    title: "Configure a provider",
    body: "Use deterministic mode with no key, or connect OpenAI, Anthropic, Gemini, Ollama, or an OpenAI-compatible endpoint with your own key.",
    href: "/settings/providers",
    action: "Provider settings",
    index: "05",
  },
  {
    icon: ShieldCheck,
    title: "Set up Guardian",
    body: "Configure drift scan frequency, Slack alerts, and whether remediation pull requests require manual approval.",
    href: "/settings/guardian",
    action: "Guardian settings",
    index: "06",
  },
];

export default function DocsPage() {
  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-5xl space-y-12 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="01"
          kicker="Documentation"
          title={
            <>
              Using <em className="text-primary">Metis.</em>
            </>
          }
          description="Metis turns a solution brief into a reviewed architecture package. This page links to the workflows available in your workspace."
          meta="Field manual"
        />

        <div className="grid gap-4 md:grid-cols-2">
          {GUIDES.map((guide, i) => (
            <Reveal key={guide.title} delay={i * 0.04}>
              <section className="group h-full rounded-2xl border border-border bg-surface p-6 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card-hover">
                <div className="flex items-center justify-between">
                  <span className="rounded-xl bg-primary/10 p-2.5 text-primary transition-colors group-hover:bg-primary/15">
                    <guide.icon className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-medium text-secondary/60">{guide.index}</span>
                </div>
                <h2 className="mt-4 font-display text-xl leading-tight text-foreground">{guide.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-secondary">{guide.body}</p>
                <Link href={guide.href} className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                  {guide.action}
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
              </section>
            </Reveal>
          ))}
        </div>

        <Reveal>
          <section className="grid gap-6 border-t border-border pt-8 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <p className="eyebrow">02 / Reference</p>
              <h2 className="mt-3 font-display text-3xl text-foreground">API access</h2>
            </div>
            <p className="text-sm leading-relaxed text-secondary">
              The backend exposes an OpenAPI schema at{" "}
              <code className="rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] text-foreground">/docs</code> on the
              API host. Requests are authenticated with the bearer token issued by{" "}
              <code className="rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] text-foreground">POST /auth/login</code>.
              Organization boundaries and role checks are enforced server-side.
            </p>
          </section>
        </Reveal>
      </div>
    </div>
  );
}
