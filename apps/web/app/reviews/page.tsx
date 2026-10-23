"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ShieldCheck,
  Upload,
  FileText,
  Search,
  ClipboardCheck,
  CheckCircle2,
  Loader2,
  X,
  Sparkles,
  ArrowUpRight,
} from "lucide-react";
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
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 lg:px-8">
        <header>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
            <ClipboardCheck className="h-3.5 w-3.5" />
            Reviews
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Architecture review</h1>
          <p className="mt-1 text-sm text-secondary">
            Upload an existing design or describe your system. Metis runs the same review pipeline used for new projects.
          </p>
        </header>

        <div className="grid gap-5 lg:grid-cols-3">
          <section className="space-y-4 lg:col-span-2">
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
                "rounded-xl border-2 border-dashed p-8 text-center transition-colors",
                isDragging ? "border-primary bg-primary/5" : "border-border bg-surface"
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
                  <div className="flex items-center gap-3 rounded-lg border border-border bg-background px-4 py-3">
                    <FileText className="h-5 w-5 text-primary" />
                    <div className="text-left">
                      <p className="text-sm font-medium text-foreground">{file.name}</p>
                      <p className="text-xs text-secondary">{(file.size / 1024).toFixed(1)} KB</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        handleFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className="rounded p-1 text-secondary hover:bg-secondary/10 hover:text-foreground"
                      aria-label="Remove file"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Choose a different file
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div className="rounded-full border border-border bg-secondary/5 p-4">
                    <Upload className="h-6 w-6 text-secondary" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">Drop an architecture artifact here</p>
                    <p className="mt-0.5 text-xs text-secondary">PDF, PNG, JPG, DOCX, Markdown, text, or JSON</p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
                    Browse files
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
              <div>
                <label htmlFor="review-name" className="text-xs font-medium text-foreground">
                  Review name
                </label>
                <input
                  id="review-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Payments platform review"
                  className="mt-1.5 h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
              </div>
              <div>
                <label htmlFor="review-notes" className="text-xs font-medium text-foreground">
                  Context and goals
                </label>
                <textarea
                  id="review-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Describe the current architecture, known pain points, and what the review should prioritize."
                  className="mt-1.5 min-h-28 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
              </div>
              <div>
                <p className="text-xs font-medium text-foreground">Review scope</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {SCOPES.map((scope) => {
                    const active = scopes.includes(scope);
                    return (
                      <button
                        key={scope}
                        type="button"
                        onClick={() => toggleScope(scope)}
                        className={cn(
                          "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                          active
                            ? "border-primary/40 bg-primary/10 text-primary"
                            : "border-border text-secondary hover:text-foreground"
                        )}
                      >
                        {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {scope}
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-500">
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-secondary">Runs the full pipeline: requirements, architecture, risks, compliance, cost, and delivery.</p>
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
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {reviewMutation.isPending ? "Starting review…" : "Run review"}
                </Button>
              </div>
            </div>
          </section>

          <aside className="space-y-5">
            <section className="rounded-xl border border-border bg-surface p-4">
              <div className="mb-3 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold text-foreground">What the review returns</h2>
              </div>
              <ul className="space-y-2 text-sm text-secondary">
                <li>Pattern and architecture assessment</li>
                <li>STRIDE threat inventory and risk register</li>
                <li>Compliance control gaps and recommendations</li>
                <li>Cost estimate and optimization opportunities</li>
                <li>Decision records and delivery plan</li>
              </ul>
            </section>

            <section className="rounded-xl border border-border bg-surface p-4">
              <h2 className="text-sm font-semibold text-foreground">Recent projects</h2>
              <div className="relative mt-2">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary/50" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Filter…"
                  className="h-8 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>
              <div className="mt-2 space-y-1">
                {isHistoryLoading ? (
                  <div className="flex justify-center py-4">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  </div>
                ) : recentReviews.length === 0 ? (
                  <p className="py-2 text-sm text-secondary">No projects yet.</p>
                ) : (
                  recentReviews.map((project) => {
                    const run = project.workflow_runs?.[0];
                    return (
                      <Link
                        key={project.id}
                        href={`/projects/${project.id}${run ? `?run=${run.id}` : ""}`}
                        className="flex items-center gap-2 rounded-lg px-1.5 py-2 transition-colors hover:bg-secondary/5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">{project.name}</p>
                          <p className="truncate text-[11px] text-secondary">
                            {run ? `${run.status} · ${new Date(run.started_at).toLocaleDateString()}` : "No runs yet"}
                          </p>
                        </div>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-secondary/40" />
                      </Link>
                    );
                  })
                )}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
