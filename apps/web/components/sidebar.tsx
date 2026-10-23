"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  FolderRoot,
  BookOpen,
  ShieldCheck,
  LayoutTemplate,
  Users,
  Building2,
  Settings,
  Boxes,
  Puzzle,
  ChevronDown,
  ChevronRight,
  Clock,
  ClipboardCheck,
  TrendingUp,
  LogOut,
  Moon,
  Sun,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchProjects } from "@/lib/api";
import { useTheme } from "@/lib/theme-context";
import { useEffect, useState } from "react";

const NAV_ITEMS = [
  { label: "Home", icon: LayoutTemplate, href: "/" },
  { label: "Projects", icon: FolderRoot, href: "/projects" },
  { label: "Reviews", icon: ClipboardCheck, href: "/reviews" },
  { label: "Guide", icon: BookOpen, href: "/docs" },
];

const ADVANCED_ITEMS = [
  { label: "Decision Records", icon: Boxes, href: "/decisions" },
  { label: "Threat Models", icon: ShieldCheck, href: "/threat-models" },
  { label: "Cost Analysis", icon: TrendingUp, href: "/cost-analysis" },
  { label: "Organization", icon: Building2, href: "/organizations" },
  { label: "Knowledge Base", icon: BookOpen, href: "/organizations/knowledge" },
  { label: "Team", icon: Users, href: "/settings/team" },
  { label: "Guardian", icon: ShieldCheck, href: "/settings/guardian" },
  { label: "Plugins", icon: Puzzle, href: "/plugins" },
  { label: "Quality Center", icon: ShieldCheck, href: "/benchmarks" },
  { label: "Billing", icon: Settings, href: "/settings/billing" },
  { label: "Pricing", icon: TrendingUp, href: "/pricing" },
];

function UserInfo() {
  const { user, logout } = useTheme();
  if (!user) return null;
  const roleBadge = user.role ? user.role.toUpperCase() : "PRO";
  return (
    <div className="mt-2 flex items-center gap-2.5 border-t border-border/40 px-2 pt-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
        {user.full_name.charAt(0).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm font-semibold text-foreground">{user.full_name}</p>
          <span className="rounded border border-primary/20 bg-primary/10 px-1 py-0.5 text-[9px] font-bold text-primary">
            {roleBadge}
          </span>
        </div>
        <p className="truncate text-[11px] text-secondary/60">{user.email}</p>
      </div>
      <button
        onClick={logout}
        className="rounded-lg p-1.5 text-secondary/50 transition-colors hover:bg-secondary/5 hover:text-foreground"
        title="Sign out"
        aria-label="Sign out"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(pathname !== "/");

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });

  const toggleProject = (projectId: string) => {
    setExpandedProjects((prev) => ({
      ...prev,
      [projectId]: !prev[projectId],
    }));
  };

  return (
    <div className="flex h-full flex-col px-3 py-5">
      <div className="mb-6 flex shrink-0 items-center justify-between px-2 lg:hidden">
        <Link href="/" onClick={onNavigate} className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-lg shadow-primary/30">
            <Boxes className="h-5 w-5 text-white" />
          </div>
          <span className="text-lg font-bold tracking-tight text-foreground">METIS</span>
        </Link>
        <button
          onClick={onNavigate}
          className="rounded-lg p-2 text-secondary hover:bg-secondary/10 hover:text-foreground"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <Link href="/" onClick={onNavigate} className="mb-6 hidden shrink-0 items-center gap-3 px-2 lg:flex">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-lg shadow-primary/30">
          <Boxes className="h-5 w-5 text-white" />
        </div>
        <div className="flex flex-col">
          <span className="text-lg font-bold leading-none tracking-tight text-foreground">METIS</span>
          <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-primary">
            Solution Engineering
          </span>
        </div>
      </Link>

      <nav className="mb-4 shrink-0 space-y-1">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
          return (
            <Link
              key={item.label}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-secondary hover:bg-secondary/5 hover:text-foreground"
              )}
            >
              <item.icon className={cn("h-4 w-4", isActive ? "text-primary" : "opacity-50")} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mb-2 shrink-0">
        <button
          onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
          className="group flex w-full items-center justify-between rounded-lg px-3 py-2 text-secondary/60 transition-colors hover:text-foreground"
        >
          <span className="text-[10px] font-semibold uppercase tracking-widest">More</span>
          {isAdvancedOpen ? (
            <ChevronDown className="h-3.5 w-3.5 opacity-50" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 opacity-50" />
          )}
        </button>

        {isAdvancedOpen && (
          <nav className="ml-4 mt-1 space-y-0.5 border-l border-border/50 pl-2">
            {ADVANCED_ITEMS.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(item.href);
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                    isActive
                      ? "bg-primary/5 text-primary"
                      : "text-secondary hover:bg-secondary/5 hover:text-foreground"
                  )}
                >
                  <item.icon className="h-3.5 w-3.5 shrink-0 opacity-50" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </div>

      <div className="-mx-1 flex-1 overflow-y-auto px-1 custom-scrollbar">
        <div className="px-2 pt-3">
          <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-secondary/40">
            Recent Projects
          </h3>

          <div className="space-y-1">
            {projects.slice(0, 8).map((project) => (
              <div key={project.id}>
                <button
                  onClick={() => toggleProject(project.id)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] font-medium text-secondary transition-colors hover:bg-secondary/5 hover:text-foreground"
                >
                  {expandedProjects[project.id] ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-40" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-40" />
                  )}
                  <span className="flex-1 truncate">{project.name}</span>
                </button>

                {expandedProjects[project.id] && (
                  <div className="ml-3 mt-0.5 space-y-0.5 border-l border-border/40 pl-2.5">
                    {project.workflow_runs?.slice(0, 5).map((run, idx) => {
                      const runIsActive = pathname.includes(run.id);
                      return (
                        <Link
                          key={run.id}
                          href={`/projects/${project.id}?run=${run.id}`}
                          onClick={onNavigate}
                          className={cn(
                            "flex items-center gap-2 rounded px-1.5 py-1 text-[11px] font-medium transition-colors",
                            runIsActive
                              ? "bg-primary/10 text-primary"
                              : "text-secondary/60 hover:bg-secondary/5 hover:text-foreground"
                          )}
                        >
                          <Clock className="h-2.5 w-2.5 shrink-0 opacity-40" />
                          <span className="truncate">
                            Run #{project.workflow_runs.length - idx}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            {projects.length === 0 && (
              <p className="px-2 text-xs text-secondary/50">No projects yet.</p>
            )}
          </div>
        </div>
      </div>

      <nav className="mt-4 shrink-0 space-y-0.5 border-t border-border/40 pt-3">
        <Link
          href="/docs"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-secondary transition-colors hover:bg-secondary/5 hover:text-foreground"
        >
          <BookOpen className="h-4 w-4 opacity-50" />
          <span>Documentation</span>
        </Link>
        <button
          onClick={toggleTheme}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] font-medium text-secondary transition-colors hover:bg-secondary/5 hover:text-foreground"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 opacity-50" />
          ) : (
            <Moon className="h-4 w-4 opacity-50" />
          )}
          <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
        </button>
        <UserInfo />
      </nav>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur lg:hidden">
        <button
          onClick={() => setMobileOpen(true)}
          className="rounded-lg p-2 text-secondary hover:bg-secondary/10 hover:text-foreground"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary">
            <Boxes className="h-4 w-4 text-white" />
          </div>
          <span className="text-sm font-bold tracking-tight text-foreground">METIS</span>
        </Link>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <aside className="navigation-paradigm absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-hidden border-r border-border bg-background shadow-2xl">
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <aside className="navigation-paradigm relative z-50 hidden h-screen w-64 shrink-0 flex-col overflow-hidden lg:flex">
        <SidebarContent />
      </aside>
    </>
  );
}
