"use client";

import { Providers } from "@/components/providers";
import { Sidebar } from "@/components/sidebar";
import { SystemTelemetry } from "@/components/system-telemetry";
import { GuidedTour } from "@/components/guided-tour";
import { FeedbackModal } from "@/components/feedback-modal";
import { useTheme } from "@/lib/theme-context";
import { useMetisStore } from "@/lib/store";
import { usePathname } from "next/navigation";
import { 
  Zap, 
  ShieldCheck, 
  TrendingUp, 
  FileStack 
} from "lucide-react";
import "./globals.css";

import { FreeTierUpgradeBanner } from "@/components/UpgradeBanner";
import { PostCheckoutSuccessModal } from "@/components/PostCheckoutSuccessModal";

function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = useTheme();
  const pathname = usePathname();
  const isPresentationMode = useMetisStore((state) => state.isPresentationMode);

  // If not authenticated, we only show the children (which will be the login UI on home page)
  if (!user) {
    return <div className="flex min-h-screen bg-background">{children}</div>;
  }

  const isFreeTier = user?.role !== "admin" && user?.role !== "architect";

  return (
    <div className="flex h-screen overflow-hidden bg-background flex-col">
      {isFreeTier && <FreeTierUpgradeBanner />}
      <PostCheckoutSuccessModal />
      <div className="flex flex-1 overflow-hidden">
        {!isPresentationMode && <Sidebar />}
        <main className="flex-1 flex flex-row overflow-hidden relative">
          <div className="absolute inset-0 bg-gradient-to-tr from-primary/5 via-transparent to-primary/5 pointer-events-none" />
          <div className="relative flex-1 flex flex-col overflow-hidden">
            {children}
          </div>
        {user && pathname === "/" && !isPresentationMode && (
          <aside className="w-[380px] shrink-0 px-10 py-12 space-y-12 overflow-y-auto utility-paradigm z-20 border-l border-border/40 relative">
            {/* Background glass effect */}
            <div className="absolute inset-0 bg-white/40 dark:bg-white/[0.01] backdrop-blur-2xl -z-10" />
            
            <section className="space-y-8">
              <div className="space-y-1">
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-secondary/40 italic">Strategic Intelligence</h3>
                <p className="text-xs text-secondary/60 font-medium italic">Global portfolio health index.</p>
              </div>
              
              <div className="grid gap-6">
                <IntelligenceMetric label="Arch Health" value="91" trend="+2.4%" icon={Zap} />
                <IntelligenceMetric label="Compliance" value="84%" trend="+1.2%" icon={ShieldCheck} />
                <IntelligenceMetric label="Risk Exposure" value="Med" trend="Stable" icon={TrendingUp} />
                <IntelligenceMetric label="Traceability" value="98%" trend="+0.5%" icon={FileStack} />
              </div>
            </section>

            <section className="p-10 rounded-[3rem] bg-primary/[0.03] border border-primary/20 space-y-8 relative overflow-hidden group">
              <div className="flex items-center gap-4 text-primary relative z-10">
                <TrendingUp className="h-5 w-5" />
                <h4 className="text-xs font-black uppercase tracking-[0.2em]">Activity Feed</h4>
              </div>
              <div className="space-y-8 relative z-10">
                <ActivityItem label="Arch Review" project="Payments Core" time="2h ago" />
                <ActivityItem label="Risk Analysis" project="Digital Banking" time="4h ago" />
                <ActivityItem label="Artifact Export" project="Wealth Mgmt" time="1d ago" />
              </div>
              {/* Decorative subtle gradient */}
              <div className="absolute -right-10 -bottom-10 w-32 h-32 bg-primary/10 blur-[50px] rounded-full group-hover:bg-primary/20 transition-all" />
            </section>

            <section className="p-10 rounded-[3rem] bg-white dark:bg-white/[0.02] border border-border/40 space-y-8">
              <div className="space-y-1">
                <h4 className="text-xs font-black uppercase tracking-[0.2em] text-secondary/40 italic">Executive Actions</h4>
                <p className="text-sm font-bold text-foreground">Global Audit</p>
              </div>
              <div className="grid gap-4">
                <button className="w-full flex items-center justify-between p-5 rounded-2xl bg-secondary/5 border border-transparent hover:border-border hover:bg-transparent transition-all group">
                  <span className="text-sm font-bold text-secondary group-hover:text-foreground">Export Global Pack</span>
                  <FileStack className="h-4 w-4 text-secondary/40 group-hover:text-primary" />
                </button>
                <button className="w-full flex items-center justify-between p-5 rounded-2xl bg-secondary/5 border border-transparent hover:border-border hover:bg-transparent transition-all group">
                  <span className="text-sm font-bold text-secondary group-hover:text-foreground">Policy Review</span>
                  <ShieldCheck className="h-4 w-4 text-secondary/40 group-hover:text-primary" />
                </button>
              </div>
            </section>
          </aside>
        )}
      </main>
    </div>
    </div>
  );
}

function IntelligenceMetric({ label, value, trend, icon: Icon }: any) {
  return (
    <div className="p-5 space-y-2 bg-white dark:bg-white/[0.02] border border-border/40 rounded-2xl shadow-sm group hover:border-primary/40 transition-colors">
      <div className="flex items-center justify-between text-secondary/40 group-hover:text-primary/60 transition-colors">
        <div className="flex items-center gap-2">
          <Icon className="h-3.5 w-3.5" />
          <span className="text-[10px] font-black uppercase tracking-tight">{label}</span>
        </div>
        <span className="text-[9px] font-bold text-green-500">{trend}</span>
      </div>
      <p className="text-2xl font-black tracking-tight text-foreground">{value}</p>
    </div>
  );
}

function ActivityItem({ label, project, time }: any) {
  return (
    <div className="flex flex-col gap-1 border-l-2 border-primary/20 pl-4 py-1">
      <p className="text-[10px] font-black text-foreground uppercase tracking-tight">{label}</p>
      <p className="text-[11px] text-secondary font-medium">{project}</p>
      <p className="text-[9px] text-secondary/40 font-bold">{time}</p>
    </div>
  );
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark paradigm-synthesis">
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
