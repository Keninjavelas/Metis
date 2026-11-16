"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";

import { ApiStatusToast } from "@/components/api-status";
import { BootScreen } from "@/components/boot-screen";
import { FeedbackTrigger } from "@/components/feedback-trigger";
import { FreeTierUpgradeBanner } from "@/components/UpgradeBanner";
import { subscribeToApiStatus, warmupApi } from "@/lib/api/client";
import { useTheme } from "@/lib/theme-context";
import { useMetisStore } from "@/lib/store";

const Sidebar = dynamic(() => import("@/components/sidebar").then((mod) => mod.Sidebar), {
  ssr: false,
  loading: () => (
    <aside
      className="relative hidden h-full w-[264px] shrink-0 border-r border-border bg-background lg:block"
      aria-hidden
    />
  ),
});

const MobileDrawer = dynamic(
  () => import("@/components/mobile-drawer").then((mod) => mod.MobileDrawer),
  { ssr: false }
);

const PostCheckoutSuccessModal = dynamic(
  () => import("@/components/PostCheckoutSuccessModal").then((mod) => mod.PostCheckoutSuccessModal),
  { ssr: false }
);

function TopRail() {
  const pathname = usePathname();
  const [clock, setClock] = useState("--:--:--");
  const [apiState, setApiState] = useState<"waking" | "online" | "offline">("online");
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches
  );

  useEffect(() => {
    return subscribeToApiStatus(setApiState);
  }, []);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!isDesktop) return;
    const format = () => {
      const now = new Date();
      const time = new Intl.DateTimeFormat(undefined, {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(now);
      const zonePart =
        new Intl.DateTimeFormat(undefined, { timeZoneName: "short" })
          .formatToParts(now)
          .find((part) => part.type === "timeZoneName")?.value || "LOCAL";
      return `${time} ${zonePart}`;
    };
    setClock(format());
    const timer = window.setInterval(() => setClock(format()), 1000);
    return () => window.clearInterval(timer);
  }, [isDesktop]);

  if (!isDesktop) return null;

  const sections: [string, string][] = [
    ["/projects/", "Project workspace"],
    ["/projects", "Project index"],
    ["/reviews", "Review desk"],
    ["/settings", "Settings"],
    ["/organizations", "Organization"],
    ["/pricing", "Plans"],
    ["/docs", "Guide"],
    ["/decisions", "Decision records"],
    ["/threat-models", "Threat models"],
    ["/cost-analysis", "Cost analysis"],
    ["/benchmarks", "Quality center"],
    ["/plugins", "Plugins"],
  ];
  const section = sections.find(([prefix]) => pathname?.startsWith(prefix))?.[1] ?? "Workspace";
  const status = {
    online: { label: "Live workspace", dot: "bg-accent" },
    waking: { label: "Waking workspace", dot: "animate-pulse bg-amber-500" },
    offline: { label: "Connection lost", dot: "bg-primary" },
  }[apiState];

  return (
    <div className="hidden h-11 shrink-0 items-center justify-between border-b border-border bg-background/80 px-8 backdrop-blur-xl lg:flex">
      <div className="flex items-center gap-2 text-[12px] text-secondary">
        <span className="font-medium text-foreground/80">Metis</span>
        <span className="text-border">/</span>
        <span>{section}</span>
      </div>
      <div className="flex items-center gap-4 text-[11px] text-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} aria-hidden />
          {status.label}
        </span>
        <span className="h-3 w-px bg-border" aria-hidden />
        <span className="font-mono tabular-nums text-foreground/60">{clock}</span>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, authLoading } = useTheme();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [checkoutReturn, setCheckoutReturn] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches
  );
  const isPresentationMode = useMetisStore((state) => state.isPresentationMode);
  const isPublicPage =
    pathname?.startsWith("/login") ||
    pathname?.startsWith("/snapshot/") ||
    pathname === "/privacy" ||
    pathname === "/terms";

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setCheckoutReturn(params.get("checkout") === "success" || params.get("payment") === "success");
  }, []);

  // Keep the free-tier API awake while a signed-in tab is open.
  useEffect(() => {
    if (!user) return;
    const timer = window.setInterval(() => void warmupApi(), 8 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [user]);

  if (!isPublicPage && (!mounted || authLoading)) {
    return <BootScreen />;
  }

  if (!user || isPublicPage) {
    return (
      <div className="min-h-screen bg-background">
        {children}
        <ApiStatusToast />
        <FeedbackTrigger />
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <FreeTierUpgradeBanner />
      {checkoutReturn ? <PostCheckoutSuccessModal /> : null}
      {!isPresentationMode && !isDesktop && (
        <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/92 px-4 backdrop-blur-xl">
          <button
            onClick={() => setMobileNavOpen(true)}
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
      )}
      {!isPresentationMode && mobileNavOpen && (
        <MobileDrawer onClose={() => setMobileNavOpen(false)} />
      )}
      <div className="flex flex-1 overflow-hidden">
        {!isPresentationMode && isDesktop && <Sidebar />}
        <main className={`relative flex-1 overflow-hidden${!isPresentationMode ? " pt-14 lg:pt-0" : ""}`}>
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(60%_100%_at_50%_0%,rgb(var(--primary)/0.045),transparent_70%)]"
            aria-hidden
          />
          <div className="relative flex h-full flex-col overflow-hidden">
            {!isPresentationMode && <TopRail />}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
          </div>
        </main>
      </div>
      <ApiStatusToast />
      <FeedbackTrigger />
    </div>
  );
}
