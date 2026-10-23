"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchProjects } from "@/lib/api";
import { ProjectPresenceCard } from "@/components/project-presence-card";
import { Button } from "@/components/ui";
import { PlusCircle, Search, Loader2, FolderRoot } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export default function ProjectsDashboard() {
  const [search, setSearch] = useState("");
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });

  const filteredProjects = projects.filter((project) =>
    project.name.toLowerCase().includes(search.toLowerCase()) ||
    project.description?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">Portfolio</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Projects</h1>
            <p className="mt-1 text-sm text-secondary">
              {projects.length} workspace{projects.length === 1 ? "" : "s"} with runs, findings, and artifacts.
            </p>
          </div>
          <Button asChild className="gap-2">
            <Link href="/?new=1">
              <PlusCircle className="h-4 w-4" />
              New project
            </Link>
          </Button>
        </header>

        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/50" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search projects…"
            className="h-9 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
          />
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : filteredProjects.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredProjects.map((project) => (
              <ProjectPresenceCard key={project.id} project={project} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 py-16 text-center">
            <div className="rounded-full border border-border bg-secondary/5 p-4">
              <FolderRoot className="h-6 w-6 text-secondary/50" />
            </div>
            <h2 className="mt-4 text-sm font-semibold text-foreground">No projects found</h2>
            <p className="mt-1 max-w-sm text-sm text-secondary">
              {search ? `No projects match “${search}”.` : "Create a project from a requirements brief or launch a demo scenario."}
            </p>
            {!search && (
              <Button asChild className="mt-4">
                <Link href="/?new=1">Create your first project</Link>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
