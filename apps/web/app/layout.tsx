"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { Providers } from "@/components/providers";
import { Sidebar } from "@/components/sidebar";
import { GuidedTour } from "@/components/guided-tour";
import { FeedbackModal } from "@/components/feedback-modal";
import { ApiStatusToast } from "@/components/api-status";
import { subscribeToApiStatus, warmupApi } from "@/lib/api/client";
import { useTheme } from "@/lib/theme-context";
import { useMetisStore } from "@/lib/store";
import "./globals.css";

import { FreeTierUpgradeBanner } from "@/components/UpgradeBanner";
import { PostCheckoutSuccessModal } from "@/components/PostCheckoutSuccessModal";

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

function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = useTheme();
  const pathname = usePathname();
  const isPresentationMode = useMetisStore((state) => state.isPresentationMode);
  const isPublicPage = pathname?.startsWith("/login") || pathname?.startsWith("/snapshot/");

  // Keep the free-tier API awake while a signed-in tab is open.
  useEffect(() => {
    if (!user) return;
    const timer = window.setInterval(() => void warmupApi(), 8 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [user]);

  if (!user || isPublicPage) {
    return (
      <div className="min-h-screen bg-background">
        {children}
        <ApiStatusToast />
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
    </div>
  );
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="paradigm-synthesis" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#faf8f3" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('metis_theme')||'light';document.documentElement.classList.toggle('dark',t==='dark');document.documentElement.style.colorScheme=t;}catch(e){}})();",
          }}
        />
      </head>
      <body className="bg-background text-foreground antialiased selection:bg-primary selection:text-primary-foreground">
        <Providers>
          <AppLayout>{children}</AppLayout>
          <GuidedTour />
          <FeedbackModal />
        </Providers>
      </body>
    </html>
  );
}
