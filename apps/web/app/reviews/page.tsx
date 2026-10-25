"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Upload,
  FileText,
  Search,
  CheckCircle2,
  Loader2,
  X,
  ArrowUpRight,
} from "lucide-react";
import { PageHeader, Reveal, SectionHeading } from "@/components/editorial";
import { Button } from "@/components/ui";
import { fetchProjects } from "@/lib/api";
import { createProject } from "@/lib/api/projects";
import { startWorkflow } from "@/lib/api/workflows";
import { cn } from "@/lib/utils";

const SCOPES = [
  "Security & compliance",
  "Cost optimization",
  "Scalability & performance",
  "Technical debt assessment",
];

const ACCEPTED_FILES = ".pdf,.png,.jpg,.jpeg,.docx,.md,.txt,.json";

export default function ArchitectureReviewPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [scopes, setScopes] = useState<string[]>(SCOPES);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [search, setSearch] = useState("");

  const { data: projects = [], isLoading: isHistoryLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });

  const reviewMutation = useMutation({
    mutationFn: async () => {
      const scopeText = scopes.length ? scopes.join(", ") : "Full architecture review";
      const requirements = [
        `Architecture review request. Focus: ${scopeText}.`,
        notes.trim(),
        file ? `Uploaded artifact: ${file.name}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      const form = new FormData();
      form.append("name", name.trim());
      form.append("description", `Review of ${file ? file.name : "existing architecture"}`);
      form.append("requirements_text", requirements);
      form.append("frameworks", "");
      if (file) {
        form.append("file", file);
      }

      const project = await createProject(form);
      const run = await startWorkflow(project.id);
      return { project, run };
    },
    onSuccess: ({ project, run }) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.push(`/projects/${project.id}?run=${run.id}`);
    },
    onError: (mutationError: Error) => {
      setError(mutationError.message || "Could not start the review.");
    },
  });

  const handleFile = (nextFile: File | null) => {
    setFile(nextFile);
    if (nextFile && !name.trim()) {
      setName(nextFile.name.replace(/\.[^.]+$/, ""));
    }
  };

  const toggleScope = (scope: string) => {
    setScopes((current) =>
      current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope]
    );
  };

  const canSubmit = name.trim().length > 0 && (notes.trim().length > 0 || file !== null);

  const recentReviews = projects
    .filter((project) =>
      `${project.name} ${project.description}`.toLowerCase().includes(search.toLowerCase())
    )
    .slice(0, 8);

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="01"
          kicker="Reviews"
          title={
            <>
              Put the design <em className="text-primary">on trial.</em>
            </>
          }
          description="Upload an existing design or describe your system. Metis runs the same review pipeline used for new projects."
          meta="STRIDE · ADR · COST"
        />

        <div className="grid gap-10 lg:grid-cols-[1.65fr_1fr]">
          <section className="space-y-6">
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                handleFile(event.dataTransfer.files?.[0] ?? null);
              }}
              className={cn(
                "rounded-2xl border border-dashed p-8 text-center transition-colors",
                isDragging ? "border-primary bg-primary/[0.05]" : "border-border bg-surface"
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_FILES}
                className="hidden"
                onChange={(event) => handleFile(event.target.files?.[0] ?? null)}
              />
              {file ? (
                <div className="flex flex-col items-center gap-3">
                  <div className="flex items-center gap-3 rounded-xl border border-border bg-background px-4 py-3">
                    <FileText className="h-5 w-5 text-primary" />
                    <div className="text-left">
                      <p className="text-sm font-medium text-foreground">{file.name}</p>
                      <p className="text-xs text-secondary">
                        {(file.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        handleFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className="p-1 text-secondary transition-colors hover:bg-secondary/10 hover:text-foreground"
                      aria-label="Remove file"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="link-underline text-xs font-medium text-primary"
                  >
                    Choose a different file
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4">
                  <div className="rounded-xl border border-border bg-background p-4">
                    <Upload className="h-5 w-5 text-secondary" />
                  </div>
                  <div>
                    <p className="font-display text-lg text-foreground">Drop an architecture artifact here</p>
                    <p className="mt-1 text-xs text-secondary">
                      PDF · PNG · JPG · DOCX · MD · TXT · JSON
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
                    Browse files
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-card">
              <SectionHeading index="01" title="Review brief" />
              <div className="space-y-2">
                <label htmlFor="review-name" className="field-label">
                  Review name
                </label>
                <input
                  id="review-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Payments platform review"
                  className="input-line"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="review-notes" className="field-label">
                  Context and goals
                </label>
                <textarea
                  id="review-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Describe the current architecture, known pain points, and what the review should prioritize."
                  className="input-line min-h-28 resize-y"
                />
              </div>
              <div className="space-y-2">
                <p className="field-label">Review scope</p>
                <div className="flex flex-wrap gap-2">
                  {SCOPES.map((scope) => {
                    const active = scopes.includes(scope);
                    return (
                      <button
                        key={scope}
                        type="button"
                        onClick={() => toggleScope(scope)}
                        className={cn("tag transition-colors", active ? "tag-accent" : "hover:border-foreground/40 hover:text-foreground")}
                      >
                        {active && <CheckCircle2 className="mr-1.5 h-3 w-3" />}
                        {scope}
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && (
                <div className="rounded-r-lg border-l-2 border-primary bg-primary/[0.06] px-3 py-2 text-sm text-primary">{error}</div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <p className="max-w-xs text-[11px] leading-relaxed text-secondary">
                  Runs the full pipeline: requirements, architecture, risks, compliance, cost, and delivery.
                </p>
                <Button
                  onClick={() => {
                    setError(null);
                    reviewMutation.mutate();
                  }}
                  disabled={!canSubmit || reviewMutation.isPending}
                  className="gap-2"
                >
                  {reviewMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  {reviewMutation.isPending ? "Starting review…" : "Run review"}
                </Button>
              </div>
            </div>
          </section>

          <aside className="space-y-8">
            <Reveal>
              <section className="rounded-2xl border border-border bg-surface p-6 shadow-card">
                <p className="eyebrow">02 / Output</p>
                <h2 className="mt-2 font-display text-xl text-foreground">What the review returns</h2>
                <ul className="mt-4 space-y-3 text-sm leading-relaxed text-secondary">
                  {[
                    "Pattern and architecture assessment",
                    "STRIDE threat inventory and risk register",
                    "Compliance control gaps and recommendations",
                    "Cost estimate and optimization opportunities",
                    "Decision records and delivery plan",
                  ].map((item, index) => (
                    <li key={item} className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                        {index + 1}
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </Reveal>

            <Reveal delay={0.08}>
              <section className="border-t border-border pt-5">
                <SectionHeading index="03" title="Recent work" />
                <div className="relative mt-4">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary/50" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Filter…"
                    aria-label="Filter recent projects"
                    className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-xs text-foreground outline-none transition-colors focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                  />
                </div>
                <div className="mt-3">
                  {isHistoryLoading ? (
                    <div className="flex justify-center py-4">
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    </div>
                  ) : recentReviews.length === 0 ? (
                    <p className="py-3 text-xs text-secondary">Nothing on file.</p>
                  ) : (
                    recentReviews.map((project) => {
                      const run = project.workflow_runs?.[0];
                      return (
                        <Link
                          key={project.id}
                          href={`/projects/${project.id}${run ? `?run=${run.id}` : ""}`}
                          className="group flex items-center gap-2 rounded-lg px-2 py-3 transition-colors hover:bg-surface"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-display text-base leading-tight text-foreground group-hover:text-primary">{project.name}</p>
                            <p className="mt-0.5 text-[11px] capitalize text-secondary">
                              {run ? `${run.status} · ${new Date(run.started_at).toLocaleDateString()}` : "No runs yet"}
                            </p>
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-secondary/40 transition-colors group-hover:text-primary" />
                        </Link>
                      );
                    })
                  )}
                </div>
              </section>
            </Reveal>
          </aside>
        </div>
      </div>
    </div>
  );
}
