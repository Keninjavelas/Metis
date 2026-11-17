"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchProjects } from "@/lib/api";
import { fetchClient } from "@/lib/api/client";
import { ProjectPresenceCard } from "@/components/project-presence-card";
import { PageHeader } from "@/components/editorial";
import { Button, Input, Textarea } from "@/components/ui";
import { AlertCircle, FileCode2, Loader2, Plus, RefreshCw, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ProjectsDashboard() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [importName, setImportName] = useState("");
  const [importContent, setImportContent] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const { data: projects = [], isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
    retry: 1,
  });

  const filteredProjects = projects.filter(
    (project) =>
      project.name.toLowerCase().includes(search.toLowerCase()) ||
      project.description?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl px-5 py-10 lg:px-10 lg:py-14">
        <PageHeader
          index="01"
          kicker="Portfolio"
          meta={`${projects.length} ${projects.length === 1 ? "workspace" : "workspaces"}`}
          title={
            <>
              Projects<em className="text-primary">.</em>
            </>
          }
          description="Every workspace carries its runs, findings, and artifacts. Open one to pick up the review where it left off."
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="secondary" onClick={() => setShowImport((v) => !v)}>
                <FileCode2 className="mr-2 h-3.5 w-3.5" />
                Import HCL / State
              </Button>
              <Button asChild>
                <Link href="/?new=1">
                  <Plus className="mr-2 h-3.5 w-3.5" />
                  New project
                </Link>
              </Button>
            </div>
          }
        />

        {showImport && (
          <form
            className="mt-6 space-y-4 rounded-2xl border border-border bg-surface p-6 shadow-card"
            onSubmit={async (e) => {
              e.preventDefault();
              setImportError(null);
              setImporting(true);
              try {
                const created = await fetchClient("/projects/import-infra", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    name: importName.trim() || "Imported Infrastructure",
                    raw_content: importContent,
                  }),
                });
                await queryClient.invalidateQueries({ queryKey: ["projects"] });
                router.push(`/projects/${created.id}`);
              } catch (err: any) {
                setImportError(err?.message || "Could not import infrastructure.");
              } finally {
                setImporting(false);
              }
            }}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl text-foreground">Import Existing Infrastructure</h2>
                <p className="text-xs text-secondary">Paste Terraform HCL, `.tfstate` JSON, or `docker-compose.yml` to synthesize a full workspace.</p>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowImport(false)}>
                Close
              </Button>
            </div>
            <Input
              value={importName}
              onChange={(e) => setImportName(e.target.value)}
              placeholder="Workspace name (e.g. Production VPC Core)"
              required
            />
            <Textarea
              value={importContent}
              onChange={(e) => setImportContent(e.target.value)}
              placeholder='resource "aws_vpc" "main" { cidr_block = "10.0.0.0/16" }'
              className="min-h-[140px] font-mono text-xs"
              required
            />
            {importError && <p className="text-xs text-primary">{importError}</p>}
            <Button type="submit" disabled={importing}>
              {importing ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
              {importing ? "Importing..." : "Import & Analyze"}
            </Button>
          </form>
        )}

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary/50" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search projects…"
              aria-label="Search projects"
              className="input-line h-10 pl-9 text-[13px]"
            />
          </div>
          <span className="text-[11px] text-secondary/70">
            {isLoading ? "Loading projects" : `${filteredProjects.length} ${filteredProjects.length === 1 ? "project" : "projects"}`}
          </span>
        </div>

        {isError ? (
          <div className="mt-8 rounded-2xl border border-primary/25 bg-surface px-6 py-16 text-center shadow-card">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <AlertCircle className="h-5 w-5" />
            </span>
            <p className="mt-4 font-display text-3xl tracking-[-0.02em] text-foreground">
              The index didn’t load.
            </p>
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-secondary">
              {(error as Error)?.message || "The workspace could not be reached. Check your connection and try again."}
            </p>
            <Button className="mt-6" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`mr-2 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              {isFetching ? "Reconnecting…" : "Try again"}
            </Button>
          </div>
        ) : isLoading ? (
          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <div key={index} className="h-[248px] animate-pulse rounded-2xl border border-border bg-surface" />
            ))}
          </div>
        ) : filteredProjects.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredProjects.map((project, index) => (
              <ProjectPresenceCard key={project.id} project={project} index={index + 1} />
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-border bg-surface px-6 py-20 text-center shadow-card">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Search className="h-5 w-5" />
            </span>
            <p className="mt-4 font-display text-3xl tracking-[-0.02em] text-foreground">
              {search ? "Nothing on file." : "The index is empty."}
            </p>
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-secondary">
              {search
                ? `No projects match “${search}”. Try a different name or framework.`
                : "Create a project from a requirements brief, or launch a demo scenario from the workspace."}
            </p>
            {!search && (
              <Button asChild className="mt-6">
                <Link href="/?new=1">Create your first project</Link>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
