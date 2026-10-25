"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

import { ApiStatusToast } from "@/components/api-status";
import { BootScreen } from "@/components/boot-screen";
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

const FreeTierUpgradeBanner = dynamic(
  () => import("@/components/UpgradeBanner").then((mod) => mod.FreeTierUpgradeBanner),
  { ssr: false }
);

const PostCheckoutSuccessModal = dynamic(
  () => import("@/components/PostCheckoutSuccessModal").then((mod) => mod.PostCheckoutSuccessModal),
  { ssr: false }
);

const FeedbackModal = dynamic(
  () => import("@/components/feedback-modal").then((mod) => mod.FeedbackModal),
  { ssr: false }
);

function DeferredFeedbackModal() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (ready) return;
    const enable = () => setReady(true);
    const events: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "scroll"];
    for (const event of events) {
      window.addEventListener(event, enable, { once: true, passive: true });
    }

    let idleHandle: number | undefined;
    let timer: number | undefined;
    if (typeof window.requestIdleCallback === "function") {
      idleHandle = window.requestIdleCallback(enable, { timeout: 6000 });
    } else {
      timer = window.setTimeout(enable, 4000);
    }

    return () => {
      for (const event of events) {
        window.removeEventListener(event, enable);
      }
      if (idleHandle !== undefined) window.cancelIdleCallback(idleHandle);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [ready]);

  return ready ? <FeedbackModal /> : null;
}

function TopRail() {
  const pathname = usePathname();
  const [clock, setClock] = useState("--:--:--");
  const [apiState, setApiState] = useState<"waking" | "online" | "offline">("online");

  useEffect(() => {
    return subscribeToApiStatus(setApiState);
  }, []);

  useEffect(() => {
    const format = () =>
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Singapore",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(new Date());
    setClock(format());
    const timer = window.setInterval(() => setClock(format()), 1000);
    return () => window.clearInterval(timer);
  }, []);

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
        <span className="font-mono tabular-nums text-foreground/60">{clock} SGT</span>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, authLoading } = useTheme();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const isPresentationMode = useMetisStore((state) => state.isPresentationMode);
  const isPublicPage = pathname?.startsWith("/login") || pathname?.startsWith("/snapshot/");

  useEffect(() => {
    setMounted(true);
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
        <DeferredFeedbackModal />
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <FreeTierUpgradeBanner />
      <PostCheckoutSuccessModal />
      <div className="flex flex-1 overflow-hidden">
        {!isPresentationMode && <Sidebar />}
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
      <DeferredFeedbackModal />
    </div>
  );
}
