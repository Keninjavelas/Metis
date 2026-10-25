"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchProjects } from "@/lib/api";
import { ProjectPresenceCard } from "@/components/project-presence-card";
import { PageHeader } from "@/components/editorial";
import { Button } from "@/components/ui";
import { Loader2, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export default function ProjectsDashboard() {
  const [search, setSearch] = useState("");
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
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
            <Button asChild>
              <Link href="/?new=1">
                <Plus className="mr-2 h-3.5 w-3.5" />
                New project
              </Link>
            </Button>
          }
        />

        <div className="mt-8 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary/50" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search projects…"
              aria-label="Search projects"
              className="input-line h-10 pl-6 text-sm"
            />
          </div>
          <span className="font-mono text-[8px] uppercase tracking-[0.18em] text-secondary/60">
            {isLoading ? "Loading index" : `${filteredProjects.length} shown`}
          </span>
        </div>

        {isLoading ? (
          <div className="mt-8 flex items-center justify-center py-20">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : filteredProjects.length > 0 ? (
          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredProjects.map((project, index) => (
              <ProjectPresenceCard key={project.id} project={project} index={index + 1} />
            ))}
          </div>
        ) : (
          <div className="mt-8 border-b border-border py-20 text-center">
            <p className="font-display text-4xl tracking-[-0.02em] text-foreground">
              {search ? "Nothing on file." : "The index is empty."}
            </p>
            <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-secondary">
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
