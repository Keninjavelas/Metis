"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchProjects } from "@/lib/api";
import { ProjectPresenceCard } from "@/components/project-presence-card";
import { Button } from "@/components/ui";
import { PlusCircle, Search, Filter, Loader2, FolderRoot } from "lucide-react";
import { motion } from "framer-motion";
import Link from "next/link";
import { useState } from "react";

export default function ProjectsDashboard() {
  const [search, setSearch] = useState("");
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });

  const filteredProjects = projects.filter(p => 
    p.name.toLowerCase().includes(search.toLowerCase()) || 
    p.description?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar bg-background">
      <div className="max-w-6xl mx-auto py-20 px-12 space-y-16">
        <header className="flex items-end justify-between border-b border-border/40 pb-12">
          <div className="space-y-4">
            <h1 className="text-6xl font-black tracking-tight text-foreground leading-none">
              Project <br />
              <span className="text-primary">Portfolio.</span>
            </h1>
            <p className="text-xl text-secondary font-medium max-w-lg leading-relaxed">
              Manage your architecture workspaces and historical review sessions in one place.
            </p>
          </div>
          <Button variant="primary" className="gap-3 py-6 px-8 text-base font-bold" asChild>
            <Link href="/">
              <PlusCircle className="h-5 w-5" />
              New Project
            </Link>
          </Button>
        </header>

        <div className="flex items-center gap-6">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-5 w-5 text-secondary/40" />
            <input 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search workspaces..." 
              className="w-full bg-white dark:bg-white/[0.03] border border-border/40 rounded-2xl pl-14 pr-6 py-4 text-lg text-foreground outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all shadow-sm"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm font-medium text-secondary/60">Loading architecture portfolio...</p>
          </div>
        ) : filteredProjects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredProjects.map((project) => (
              <ProjectPresenceCard key={project.id} project={project} />
            ))}
          </div>
        ) : (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center py-32 text-center space-y-6 bg-white dark:bg-white/[0.01] rounded-3xl border border-border/40 border-dashed"
          >
            <div className="p-8 rounded-full bg-secondary/5 border border-border/40">
              <FolderRoot className="h-12 w-12 text-secondary/20" />
            </div>
            <div className="space-y-1">
              <h3 className="text-2xl font-bold text-foreground tracking-tight">No projects found</h3>
              <p className="text-base text-secondary/60 max-w-sm mx-auto leading-relaxed font-medium">
                {search ? `No projects match "${search}"` : "Your solution engineering portfolio is empty."}
              </p>
            </div>
            {!search && (
              <Button variant="primary" asChild>
                <Link href="/">Create your first project</Link>
              </Button>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}
