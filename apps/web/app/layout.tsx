"use client";

import { usePathname } from "next/navigation";

import { Providers } from "@/components/providers";
import { Sidebar } from "@/components/sidebar";
import { SystemTelemetry } from "@/components/system-telemetry";
import { GuidedTour } from "@/components/guided-tour";
import { FeedbackModal } from "@/components/feedback-modal";
import { useTheme } from "@/lib/theme-context";
import { useMetisStore } from "@/lib/store";
import "./globals.css";

import { FreeTierUpgradeBanner } from "@/components/UpgradeBanner";
import { PostCheckoutSuccessModal } from "@/components/PostCheckoutSuccessModal";

function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = useTheme();
  const pathname = usePathname();
  const isPresentationMode = useMetisStore((state) => state.isPresentationMode);
  const isPublicPage = pathname?.startsWith("/login") || pathname?.startsWith("/snapshot/");

  // Login and public snapshot pages render without the workspace shell.
  if (!user || isPublicPage) {
    return <div className="flex min-h-screen bg-background">{children}</div>;
  }

  const isFreeTier = user?.role !== "admin" && user?.role !== "architect";

  return (
    <div className="flex h-screen overflow-hidden bg-background flex-col">
      {isFreeTier && <FreeTierUpgradeBanner />}
      <PostCheckoutSuccessModal />
      <div className="flex flex-1 overflow-hidden">
        {!isPresentationMode && <Sidebar />}
        <main className={`flex-1 overflow-hidden relative${!isPresentationMode ? " pt-14 lg:pt-0" : ""}`}>
          <div className="absolute inset-0 bg-gradient-to-tr from-primary/5 via-transparent to-primary/5 pointer-events-none" />
          <div className="relative h-full flex flex-col overflow-hidden">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="paradigm-synthesis" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('metis_theme')||'dark';document.documentElement.classList.toggle('dark',t==='dark');document.documentElement.style.colorScheme=t;}catch(e){}})();",
          }}
        />
      </head>
      <body className="bg-background text-foreground antialiased selection:bg-primary/30">
        <Providers>
          <AppLayout>{children}</AppLayout>
          <GuidedTour />
          <FeedbackModal />
        </Providers>
      </body>
    </html>
  );
}
