"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Moon,
  Sun,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchProjects } from "@/lib/api";
import { useTheme } from "@/lib/theme-context";
import { useEffect, useState } from "react";

const NAV_ITEMS = [
  { label: "Workspace", href: "/" },
  { label: "Projects", href: "/projects" },
  { label: "Reviews", href: "/reviews" },
  { label: "Guide", href: "/docs" },
];

const ADVANCED_ITEMS = [
  { label: "Decision Records", href: "/decisions" },
  { label: "Threat Models", href: "/threat-models" },
  { label: "Cost Analysis", href: "/cost-analysis" },
  { label: "Organization", href: "/organizations" },
  { label: "Knowledge Base", href: "/organizations/knowledge" },
  { label: "Team", href: "/settings/team" },
  { label: "Guardian", href: "/settings/guardian" },
  { label: "Plugins", href: "/plugins" },
  { label: "Quality Center", href: "/benchmarks" },
  { label: "Billing", href: "/settings/billing" },
  { label: "Pricing", href: "/pricing" },
];

function Wordmark({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link href="/" onClick={onNavigate} className="group block border-b border-border px-6 pb-6 pt-7">
      <div className="flex items-start justify-between">
        <span className="font-display text-[2.35rem] leading-[0.8] tracking-[-0.03em] text-foreground">
          Metis
        </span>
        <span className="mt-1 h-2 w-2 bg-primary transition-transform duration-500 group-hover:rotate-45" />
      </div>
      <div className="mt-4 flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.24em] text-secondary">
        <span>Solution Engineering</span>
        <span className="h-px flex-1 bg-border" aria-hidden />
        <span>2026</span>
      </div>
    </Link>
  );
}

function NavItem({
  label,
  href,
  index,
  active,
  onNavigate,
}: {
  label: string;
  href: string;
  index: number;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={cn(
        "group relative flex items-center justify-between border-b border-border/70 px-6 py-3 transition-colors duration-300",
        active ? "bg-surface text-foreground" : "text-secondary hover:bg-surface/50 hover:text-foreground",
      )}
    >
      {active ? <span className="absolute inset-y-0 left-0 w-[2px] bg-primary" aria-hidden /> : null}
      <span className="flex items-baseline gap-3">
        <span className={cn("font-mono text-[9px] tracking-[0.1em]", active ? "text-primary" : "text-secondary/60")}>
          {String(index).padStart(2, "0")}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em]">{label}</span>
      </span>
      <ArrowUpRight
        className={cn(
          "h-3 w-3 transition-all duration-300",
          active ? "text-primary" : "-translate-x-1 opacity-0 group-hover:translate-x-0 group-hover:opacity-60",
        )}
      />
    </Link>
  );
}

function UserInfo() {
  const { user, logout } = useTheme();
  if (!user) return null;
  const initials = user.full_name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="border-t border-border px-6 py-4">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-border bg-surface font-mono text-[10px] tracking-[0.08em] text-foreground">
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-body text-[13px] font-medium text-foreground">{user.full_name}</p>
          <p className="truncate font-mono text-[9px] uppercase tracking-[0.12em] text-secondary">
            {user.role || "member"} · {user.email.split("@")[0]}
          </p>
        </div>
        <button
          onClick={logout}
          className="p-1.5 text-secondary transition-colors hover:text-primary"
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut className="h-3.5 w-3.5" />
        </button>
      </div>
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
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3 lg:hidden">
        <Link href="/" onClick={onNavigate} className="font-display text-2xl leading-none">
          Metis
        </Link>
        <button
          onClick={onNavigate}
          className="p-2 text-secondary hover:text-foreground"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="hidden shrink-0 lg:block">
        <Wordmark onNavigate={onNavigate} />
      </div>

      <nav className="shrink-0" aria-label="Primary">
        {NAV_ITEMS.map((item, index) => {
          const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
          return (
            <NavItem
              key={item.label}
              label={item.label}
              href={item.href}
              index={index + 1}
              active={isActive}
              onNavigate={onNavigate}
            />
          );
        })}
      </nav>

      <div className="shrink-0 border-b border-border/70">
        <button
          onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
          className="flex w-full items-center justify-between px-6 py-3 text-secondary transition-colors hover:text-foreground"
          aria-expanded={isAdvancedOpen}
        >
          <span className="flex items-baseline gap-3">
            <span className="font-mono text-[9px] tracking-[0.1em] text-secondary/60">05</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em]">More</span>
          </span>
          {isAdvancedOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>

        {isAdvancedOpen && (
          <div className="max-h-[30vh] overflow-y-auto border-t border-border/50 py-1 custom-scrollbar">
            {ADVANCED_ITEMS.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(item.href);
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-center justify-between px-6 py-1.5 font-mono text-[9px] uppercase tracking-[0.14em] transition-colors",
                    isActive ? "text-primary" : "text-secondary/80 hover:text-foreground",
                  )}
                >
                  <span>{item.label}</span>
                  {isActive ? <span className="h-1 w-1 bg-primary" aria-hidden /> : null}
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-secondary">Recent projects</span>
          <span className="font-mono text-[9px] text-secondary/60">{projects.length}</span>
        </div>

        <div>
          {projects.slice(0, 9).map((project, index) => (
            <div key={project.id}>
              <button
                onClick={() => toggleProject(project.id)}
                className="group flex w-full items-baseline gap-3 px-6 py-2 text-left transition-colors hover:bg-surface/50"
              >
                <span className="font-mono text-[8px] text-secondary/50">{String(index + 1).padStart(2, "0")}</span>
                <span className="min-w-0 flex-1 truncate font-display text-[15px] leading-tight text-foreground/90 transition-colors group-hover:text-primary">
                  {project.name}
                </span>
                {expandedProjects[project.id] ? (
                  <ChevronDown className="h-3 w-3 shrink-0 text-secondary/50" />
                ) : (
                  <ChevronRight className="h-3 w-3 shrink-0 text-secondary/30 transition-colors group-hover:text-secondary" />
                )}
              </button>

              {expandedProjects[project.id] && (
                <div className="pb-1">
                  {project.workflow_runs?.slice(0, 5).map((run, runIndex) => (
                    <Link
                      key={run.id}
                      href={`/projects/${project.id}?run=${run.id}`}
                      onClick={onNavigate}
                      className={cn(
                        "flex items-center gap-2 py-1 pl-14 pr-6 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors",
                        pathname.includes(run.id) ? "text-primary" : "text-secondary/60 hover:text-foreground",
                      )}
                    >
                      <span className="h-px w-2 bg-current opacity-40" aria-hidden />
                      Run {String(project.workflow_runs.length - runIndex).padStart(2, "0")}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
          {projects.length === 0 && (
            <p className="px-6 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-secondary/50">
              No projects yet
            </p>
          )}
        </div>
      </div>

      <div className="shrink-0 border-t border-border">
        <div className="flex items-center justify-between px-6 py-3">
          <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-secondary">Appearance</span>
          <button
            onClick={toggleTheme}
            className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-secondary transition-colors hover:text-foreground"
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
            {theme === "dark" ? "Light" : "Dark"}
          </button>
        </div>
        <UserInfo />
      </div>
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
      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur lg:hidden">
        <button
          onClick={() => setMobileOpen(true)}
          className="p-2 text-secondary hover:text-foreground"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
        <Link href="/" className="flex items-baseline gap-2">
          <span className="font-display text-2xl leading-none">Metis</span>
          <span className="h-1.5 w-1.5 bg-primary" />
        </Link>
        <span className="font-mono text-[8px] uppercase tracking-[0.18em] text-secondary">Workspace</span>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <aside className="absolute inset-y-0 left-0 flex w-[82vw] max-w-[320px] flex-col overflow-hidden border-r border-border bg-background">
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <aside className="relative z-40 hidden h-full w-[264px] shrink-0 flex-col overflow-hidden border-r border-border bg-background lg:flex">
        <SidebarContent />
        <div className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 xl:block">
          <span className="writing-vertical font-mono text-[8px] uppercase tracking-[0.3em] text-secondary/40">
            Architecture intelligence — Singapore
          </span>
        </div>
      </aside>
    </>
  );
}
