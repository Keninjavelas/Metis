"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { Providers } from "@/components/providers";
import { Sidebar } from "@/components/sidebar";
import { GuidedTour } from "@/components/guided-tour";
import { FeedbackModal } from "@/components/feedback-modal";
import { EditorialCursor } from "@/components/editorial";
import { useTheme } from "@/lib/theme-context";
import { useMetisStore } from "@/lib/store";
import "./globals.css";

import { FreeTierUpgradeBanner } from "@/components/UpgradeBanner";
import { PostCheckoutSuccessModal } from "@/components/PostCheckoutSuccessModal";

function TopRail() {
  const pathname = usePathname();
  const [clock, setClock] = useState("--:--:--");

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

  const section = pathname?.startsWith("/projects/")
    ? "Project workspace"
    : pathname?.startsWith("/projects")
      ? "Project index"
      : pathname?.startsWith("/reviews")
        ? "Review desk"
        : pathname?.startsWith("/settings")
          ? "Settings"
          : pathname?.startsWith("/organizations")
            ? "Organization"
            : pathname?.startsWith("/pricing")
              ? "Plans"
              : "Workspace";

  return (
    <div className="hidden h-8 shrink-0 items-center justify-between border-b border-border px-6 font-mono text-[8px] uppercase tracking-[0.2em] text-secondary lg:flex">
      <div className="flex items-center gap-3">
        <span className="h-1 w-1 bg-primary" aria-hidden />
        <span>Metis</span>
        <span className="h-px w-4 bg-border" aria-hidden />
        <span className="text-foreground/70">{section}</span>
      </div>
      <div className="flex items-center gap-5">
        <span>Architecture intelligence</span>
        <span className="h-px w-4 bg-border" aria-hidden />
        <span className="tabular-nums text-foreground/70">{clock} SGT</span>
      </div>
    </div>
  );
}

function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = useTheme();
  const pathname = usePathname();
  const isPresentationMode = useMetisStore((state) => state.isPresentationMode);
  const isPublicPage = pathname?.startsWith("/login") || pathname?.startsWith("/snapshot/");

  if (!user || isPublicPage) {
    return <div className="min-h-screen bg-background">{children}</div>;
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <FreeTierUpgradeBanner />
      <PostCheckoutSuccessModal />
      <div className="flex flex-1 overflow-hidden">
        {!isPresentationMode && <Sidebar />}
        <main className={`relative flex-1 overflow-hidden${!isPresentationMode ? " pt-14 lg:pt-0" : ""}`}>
          <div className="pointer-events-none absolute inset-0 grid-field opacity-70" aria-hidden />
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgb(var(--background))_0%,transparent_62%)]"
            aria-hidden
          />
          <div className="relative flex h-full flex-col overflow-hidden">
            {!isPresentationMode && <TopRail />}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="paradigm-synthesis" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#0d0c0b" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('metis_theme')||'dark';document.documentElement.classList.toggle('dark',t==='dark');document.documentElement.style.colorScheme=t;}catch(e){}})();",
          }}
        />
      </head>
      <body className="bg-background text-foreground antialiased selection:bg-primary selection:text-primary-foreground">
        <Providers>
          <AppLayout>{children}</AppLayout>
          <GuidedTour />
          <FeedbackModal />
          <EditorialCursor />
        </Providers>
      </body>
    </html>
  );
}
