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

const GUIDES = [
  {
    icon: BookOpen,
    title: "Create your first project",
    body: "Start from a business brief or upload a PDF, DOCX, Markdown, or text file. Requirements are extracted and traced through every downstream stage.",
    href: "/?new=1",
    action: "New project",
  },
  {
    icon: Boxes,
    title: "Review the architecture",
    body: "Open a project workspace to inspect requirements, patterns, services, risks, compliance mappings, cost estimates, ADRs, and artifacts.",
    href: "/projects",
    action: "Open projects",
  },
  {
    icon: ShieldHalf,
    title: "Model threats and controls",
    body: "Threat inventory is aggregated across projects with likelihood and impact, mapped to STRIDE and OWASP categories.",
    href: "/threat-models",
    action: "Threat models",
  },
  {
    icon: FileStack,
    title: "Export artifacts",
    body: "Each completed run writes a PDF report, a JSON bundle, and Markdown outputs. Downloads use your authenticated session.",
    href: "/projects",
    action: "Browse artifacts",
  },
  {
    icon: KeyRound,
    title: "Configure a provider",
    body: "Use deterministic mode with no key, or connect OpenAI, Anthropic, Gemini, Ollama, or an OpenAI-compatible endpoint with your own key.",
    href: "/settings/providers",
    action: "Provider settings",
  },
  {
    icon: ShieldCheck,
    title: "Set up Guardian",
    body: "Configure drift scan frequency, Slack alerts, and whether remediation pull requests require manual approval.",
    href: "/settings/guardian",
    action: "Guardian settings",
  },
];

export default function DocsPage() {
  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-5xl space-y-8 px-5 py-8 lg:px-8">
        <header className="border-b border-border pb-6">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
            <BookOpen className="h-3.5 w-3.5" />
            Documentation
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Using Metis</h1>
          <p className="mt-2 max-w-2xl text-sm text-secondary">
            Metis turns a solution brief into a reviewed architecture package. This page links to the workflows
            available in your workspace.
          </p>
        </header>

        <div className="grid gap-4 md:grid-cols-2">
          {GUIDES.map((guide) => (
            <section key={guide.title} className="rounded-xl border border-border bg-surface p-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <guide.icon className="h-4 w-4" />
              </div>
              <h2 className="mt-3 text-sm font-semibold text-foreground">{guide.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-secondary">{guide.body}</p>
              <Link
                href={guide.href}
                className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                {guide.action} <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </section>
          ))}
        </div>

        <section className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-sm font-semibold text-foreground">API access</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-secondary">
            The backend exposes an OpenAPI schema at <code className="rounded bg-secondary/10 px-1 py-0.5 font-mono text-xs">/docs</code>{" "}
            on the API host. Requests are authenticated with the bearer token issued by{" "}
            <code className="rounded bg-secondary/10 px-1 py-0.5 font-mono text-xs">POST /auth/login</code>.
            Organization boundaries and role checks are enforced server-side.
          </p>
        </section>
      </div>
    </div>
  );
}
