"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { 
  PlusCircle, 
  FolderRoot, 
  Search, 
  ShieldCheck, 
  FileStack, 
  LayoutTemplate, 
  Users,
  Building2,
  Settings, 
  BookOpen, 
  HelpCircle,
  Boxes,
  ChevronDown,
  ChevronRight,
  Clock,
  ClipboardCheck,
  TrendingUp
} from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchProjects } from "@/lib/api";
import { useState } from "react";

const NAV_ITEMS = [
  { label: "Executive Home", icon: LayoutTemplate, href: "/" },
  { label: "Architecture Portfolio", icon: FolderRoot, href: "/projects" },
  { label: "Architecture Reviews", icon: ClipboardCheck, href: "/reviews" },
  { label: "Decision Records (ADR)", icon: Boxes, href: "/decisions" },
  { label: "Threat Modeling", icon: ShieldCheck, href: "/threat-models" },
  { label: "Cost & Efficiency", icon: TrendingUp, href: "/cost-analysis" },
  { label: "Organization Hub", icon: Building2, href: "/organizations" },
  { label: "Compliance Center", icon: ShieldCheck, href: "/compliance" },
];

const BOTTOM_ITEMS = [
  { label: "Documentation", icon: BookOpen, href: "/docs" },
  { label: "Help", icon: HelpCircle, href: "/help" },
];

export function Sidebar() {
  const pathname = usePathname();
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });

  const toggleProject = (projectId: string) => {
    setExpandedProjects(prev => ({
      ...prev,
      [projectId]: !prev[projectId]
    }));
  };

  return (
    <aside className={cn(
      "h-screen w-[320px] flex flex-col shrink-0 overflow-hidden navigation-paradigm relative z-50",
    )}>
      <div className="flex flex-col h-full px-8 py-12">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-5 px-3 mb-16 shrink-0 group">
          <div className="flex h-14 w-14 items-center justify-center transition-all group-hover:scale-110 group-hover:rotate-12 rounded-2xl bg-primary shadow-2xl shadow-primary/40">
            <Boxes className="h-8 w-8 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="font-black text-3xl tracking-tighter text-foreground leading-none">METIS</span>
            <span className="text-xs font-black tracking-[0.3em] text-primary mt-2 uppercase italic">Enterprise</span>
          </div>
        </Link>

        {/* Main Nav */}
        <nav className="space-y-2 mb-12 shrink-0">
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
            return (
              <Link
                key={item.label}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-5 py-3 text-base font-bold transition-all rounded-xl",
                  isActive 
                    ? "bg-primary/10 text-primary shadow-sm" 
                    : "text-secondary hover:text-foreground hover:bg-secondary/5"
                )}
              >
                <item.icon className={cn("h-5 w-5", isActive ? "text-primary" : "opacity-40")} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Project History List */}
        <div className="flex-1 overflow-y-auto custom-scrollbar -mx-2 px-2">
          <div className="space-y-8">
            <div className="px-2">
              <h3 className="text-xs font-semibold uppercase tracking-widest mb-4 text-secondary/40">Recent Projects</h3>
              
              <div className="space-y-3">
                {projects.map((project) => (
                  <div key={project.id} className="space-y-2">
                    <button
                      onClick={() => toggleProject(project.id)}
                      className="flex items-center gap-3 w-full px-2 py-2 text-sm font-medium transition-all group text-left text-secondary hover:text-foreground hover:bg-white/[0.02] rounded-lg"
                    >
                      {expandedProjects[project.id] ? (
                        <ChevronDown className="h-4 w-4 shrink-0 opacity-40" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 opacity-40" />
                      )}
                      <span className="truncate flex-1">{project.name}</span>
                    </button>

                    {expandedProjects[project.id] && (
                      <div className="ml-4 space-y-0.5 border-l border-border/40 pl-3 mt-1">
                        {project.workflow_runs?.slice(0, 5).map((run, idx) => {
                          const runIsActive = pathname.includes(run.id);
                          return (
                            <Link
                              key={run.id}
                              href={`/projects/${project.id}?run=${run.id}`}
                              className={cn(
                                "flex items-center gap-2 px-2 py-1 text-[11px] font-medium transition-all rounded-sm",
                                runIsActive ? "bg-primary/10 text-primary" : "text-secondary/60 hover:text-foreground hover:bg-white/[0.01]"
                              )}
                            >
                              <Clock className="h-2.5 w-2.5 shrink-0 opacity-40" />
                              <span className="truncate">Run #{project.workflow_runs.length - idx}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Nav */}
        <nav className="space-y-0.5 pt-6 border-t border-border/40 mt-6 shrink-0">
          {BOTTOM_ITEMS.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="flex items-center gap-2.5 px-3 py-2 text-sm font-medium transition-all text-secondary hover:text-foreground hover:bg-white/[0.02] rounded-md"
            >
              <item.icon className="h-4 w-4 opacity-40" />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </aside>
  );
}
