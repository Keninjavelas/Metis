"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FolderKanban,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plug,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchProjects } from "@/lib/api";
import { fetchClient } from "@/lib/api/client";
import { useTheme } from "@/lib/theme-context";
import { useEffect, useState } from "react";

const NAV_ITEMS: { label: string; href: string; icon: LucideIcon }[] = [
  { label: "Workspace", href: "/", icon: LayoutDashboard },
  { label: "Projects", href: "/projects", icon: FolderKanban },
  { label: "Reviews", href: "/reviews", icon: ShieldCheck },
  { label: "Guide", href: "/docs", icon: BookOpen },
];

const TOOL_ITEMS: { label: string; href: string; icon: LucideIcon }[] = [
  { label: "Decision records", href: "/decisions", icon: BookOpen },
  { label: "Threat models", href: "/threat-models", icon: ShieldCheck },
  { label: "Cost analysis", href: "/cost-analysis", icon: Gauge },
  { label: "Quality center", href: "/benchmarks", icon: Gauge },
  { label: "Plugins", href: "/plugins", icon: Plug },
];

const ORG_ITEMS: { label: string; href: string; icon: LucideIcon }[] = [
  { label: "Organization", href: "/organizations", icon: Building2 },
  { label: "Team", href: "/settings/team", icon: Users },
  { label: "Billing", href: "/settings/billing", icon: CreditCard },
];

function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link
      href="/"
      onClick={onNavigate}
      className="group flex items-center gap-3 px-5 pb-5 pt-5"
      aria-label="Metis workspace"
    >
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground font-display text-[19px] leading-none text-background shadow-xs transition-transform duration-300 group-hover:-rotate-3">
        M
        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border-2 border-background bg-primary" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block font-display text-[21px] leading-none tracking-[-0.02em] text-foreground">
          Metis
        </span>
        <span className="mt-1 block text-[10px] font-medium tracking-[0.02em] text-secondary">
          Architecture intelligence
        </span>
      </span>
    </Link>
  );
}

function WorkspaceCard() {
  const { data: usage } = useQuery<{ tier?: string }>({
    queryKey: ["org-usage"],
    queryFn: () => fetchClient("/organizations/me/usage/detailed"),
    staleTime: 5 * 60 * 1000,
  });
  const tier = usage?.tier;
  const planLabel = tier ? `${tier.charAt(0).toUpperCase()}${tier.slice(1)} plan` : "Workspace";

  return (
    <div className="mx-4 mb-5 rounded-xl border border-border bg-surface px-3.5 py-3 shadow-xs">
      <div className="flex items-center gap-2.5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Building2 className="h-3.5 w-3.5" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold leading-tight text-foreground">Personal workspace</p>
          <p className="mt-0.5 text-[10px] leading-none text-secondary">{planLabel}</p>
        </div>
      </div>
      <Link
        href="/pricing"
        className="mt-2.5 flex items-center justify-between rounded-lg bg-primary/[0.06] px-2.5 py-1.5 text-[10px] font-semibold text-primary transition-colors hover:bg-primary/10"
      >
        Upgrade plan
        <ArrowUpRight className="h-3 w-3" />
      </Link>
    </div>
  );
}

function NavItem({
  label,
  href,
  icon: Icon,
  active,
  onNavigate,
}: {
  label: string;
  href: string;
  icon: LucideIcon;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-all duration-200",
        active
          ? "bg-primary/[0.08] text-primary"
          : "text-secondary hover:bg-surface hover:text-foreground",
      )}
    >
      <Icon
        className={cn("h-4 w-4 shrink-0", active ? "text-primary" : "text-secondary/75 group-hover:text-foreground")}
        strokeWidth={1.85}
      />
      <span className="flex-1 truncate">{label}</span>
      {active ? <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden /> : null}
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
    <div className="flex items-center gap-2.5 rounded-xl border border-border bg-surface px-2.5 py-2 shadow-xs">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-[#e8b15c] text-[10px] font-semibold text-primary-foreground">
        {initials}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12px] font-semibold leading-tight text-foreground">{user.full_name}</p>
        <p className="mt-0.5 truncate text-[10px] leading-none text-secondary">
          {user.role ? `${user.role.charAt(0).toUpperCase()}${user.role.slice(1)}` : "Member"}
        </p>
      </div>
      <button
        onClick={logout}
        className="rounded-lg p-1.5 text-secondary transition-colors hover:bg-primary/10 hover:text-primary"
        title="Sign out"
        aria-label="Sign out"
      >
        <LogOut className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [isToolsOpen, setIsToolsOpen] = useState(pathname !== "/" && pathname !== "/projects");

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3 lg:hidden">
        <Link href="/" onClick={onNavigate} className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-foreground font-display text-sm text-background">
            M
          </span>
          <span className="font-display text-xl leading-none">Metis</span>
        </Link>
        <button
          onClick={onNavigate}
          className="rounded-lg p-2 text-secondary hover:bg-surface hover:text-foreground"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="hidden shrink-0 lg:block">
        <Brand onNavigate={onNavigate} />
      </div>

      <div className="hidden shrink-0 lg:block">
        <WorkspaceCard />
      </div>

      <nav className="shrink-0 px-3" aria-label="Primary">
        <div className="space-y-0.5">
          {NAV_ITEMS.map((item) => (
            <NavItem
              key={item.label}
              {...item}
              active={isActive(item.href)}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      </nav>

      <div className="mt-5 shrink-0 border-t border-border/70 px-3 pt-4">
        <button
          onClick={() => setIsToolsOpen(!isToolsOpen)}
          className="flex w-full items-center justify-between px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-secondary/70 transition-colors hover:text-foreground"
          aria-expanded={isToolsOpen}
        >
          More tools
          {isToolsOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>

        {isToolsOpen ? (
          <div className="max-h-[26vh] space-y-0.5 overflow-y-auto pb-2 custom-scrollbar">
            {TOOL_ITEMS.map((item) => (
              <NavItem
                key={item.label}
                {...item}
                active={isActive(item.href)}
                onNavigate={onNavigate}
              />
            ))}
            {ORG_ITEMS.map((item) => (
              <NavItem
                key={item.label}
                {...item}
                active={isActive(item.href)}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        ) : null}
      </div>

      <div className="mt-4 min-h-0 flex-1 overflow-y-auto border-t border-border/70 pt-4 custom-scrollbar">
        <div className="flex items-center justify-between px-6 pb-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-secondary/70">
            Recent projects
          </span>
          <span className="font-mono text-[10px] text-secondary/60">{projects.length}</span>
        </div>

        <div className="space-y-0.5 px-3">
          {projects.slice(0, 8).map((project) => {
            const latestRun = project.workflow_runs?.[0];
            const href = `/projects/${project.id}${latestRun ? `?run=${latestRun.id}` : ""}`;
            const active = pathname.startsWith(`/projects/${project.id}`);
            return (
              <Link
                key={project.id}
                href={href}
                onClick={onNavigate}
                className={cn(
                  "group flex items-center gap-2.5 rounded-lg px-3 py-2 transition-colors",
                  active ? "bg-primary/[0.06]" : "hover:bg-surface",
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 shrink-0 rounded-full",
                    latestRun ? "bg-accent/80" : "bg-border",
                  )}
                  aria-hidden
                />
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate text-[12.5px] leading-tight transition-colors",
                    active ? "font-medium text-primary" : "text-foreground/80 group-hover:text-foreground",
                  )}
                >
                  {project.name}
                </span>
                {latestRun?.health_score != null ? (
                  <span className="font-mono text-[10px] tabular-nums text-secondary/60">
                    {latestRun.health_score}
                  </span>
                ) : (
                  <ChevronRight className="h-3 w-3 shrink-0 text-secondary/30 transition-transform group-hover:translate-x-0.5" />
                )}
              </Link>
            );
          })}
          {projects.length === 0 ? (
            <p className="px-3 py-2 text-[11px] text-secondary/60">No projects yet</p>
          ) : null}
        </div>

        {projects.length > 0 ? (
          <Link
            href="/projects"
            onClick={onNavigate}
            className="mx-3 mt-2 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-medium text-secondary transition-colors hover:text-foreground"
          >
            All projects
            <ArrowUpRight className="h-3 w-3" />
          </Link>
        ) : null}
      </div>

      <div className="shrink-0 border-t border-border p-3">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-[11px] text-secondary">Appearance</span>
          <button
            onClick={toggleTheme}
            className="flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-secondary transition-colors hover:border-foreground/20 hover:text-foreground"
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
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches
  );

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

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
      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/92 px-4 backdrop-blur-xl lg:hidden">
        <button
          onClick={() => setMobileOpen(true)}
          className="rounded-lg p-2 text-secondary hover:bg-surface hover:text-foreground"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
        <Link href="/" className="flex items-center gap-2" prefetch={false}>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-foreground font-display text-sm text-background">
            M
          </span>
          <span className="font-display text-xl leading-none">Metis</span>
        </Link>
        <Link
          href="/projects"
          prefetch={false}
          className="rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-secondary"
        >
          Projects
        </Link>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-foreground/35 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <aside className="absolute inset-y-0 left-0 flex w-[84vw] max-w-[322px] flex-col overflow-hidden border-r border-border bg-background shadow-float">
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <aside className="relative z-40 hidden h-full w-[264px] shrink-0 flex-col overflow-hidden border-r border-border bg-background lg:flex">
        {isDesktop ? <SidebarContent /> : null}
      </aside>
    </>
  );
}
