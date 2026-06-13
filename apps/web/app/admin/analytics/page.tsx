"use client";

import { useEffect, useState } from "react";
import { TrendingUp, Users, Presentation, Settings, MessageSquare } from "lucide-react";
import { Badge } from "@/components/ui";

export default function AdminAnalyticsPage() {
  const [metrics, setMetrics] = useState<any>(null);
  const [feedback, setFeedback] = useState<any[]>([]);

  useEffect(() => {
    // In a real implementation, we would fetch from the /telemetry/dashboard and /feedback APIs
    // For now, we mock some data for the presentation
    setMetrics({
      signups: 42,
      demo_launches: 156,
      workflow_runs: 89,
      conversion_rate: "12.4%"
    });

    setFeedback([
      { id: "1", type: "feature", description: "Would love to see AWS CDK export", status: "new" },
      { id: "2", type: "bug", description: "Demo launch button sometimes spins forever", status: "new" },
      { id: "3", type: "ux", description: "The architecture node colors are a bit hard to read in dark mode", status: "reviewed" }
    ]);
  }, []);

  return (
    <div className="flex-1 overflow-y-auto bg-background p-12">
      <div className="max-w-6xl mx-auto space-y-12">
        <header className="space-y-2">
          <Badge tone="primary">Admin Workspace</Badge>
          <h1 className="text-4xl font-black uppercase italic">Launch Analytics</h1>
          <p className="text-secondary">Real-time telemetry and validation metrics for the Metis V1 launch.</p>
        </header>

        <section className="grid grid-cols-4 gap-6">
          <MetricCard icon={Users} label="Total Signups" value={metrics?.signups || 0} trend="+5 this hour" />
          <MetricCard icon={Presentation} label="Demo Launches" value={metrics?.demo_launches || 0} trend="+12 this hour" />
          <MetricCard icon={Settings} label="Workflows Run" value={metrics?.workflow_runs || 0} trend="Stable" />
          <MetricCard icon={TrendingUp} label="Est. Conversion" value={metrics?.conversion_rate || "0%"} trend="+2.1%" />
        </section>

        <section className="space-y-6">
          <h2 className="text-2xl font-black uppercase italic border-b border-border/40 pb-4">Recent Feedback</h2>
          <div className="space-y-4">
            {feedback.map(item => (
              <div key={item.id} className="p-6 bg-white dark:bg-white/[0.02] border border-border/40 rounded-2xl flex items-start gap-4">
                <div className={`p-3 rounded-xl ${item.type === 'bug' ? 'bg-red-500/10 text-red-500' : item.type === 'ux' ? 'bg-amber-500/10 text-amber-500' : 'bg-primary/10 text-primary'}`}>
                  <MessageSquare className="h-5 w-5" />
                </div>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-black uppercase tracking-widest">{item.type}</span>
                    <Badge variant={item.status === 'new' ? 'default' : 'outline'} className="text-[9px]">
                      {item.status}
                    </Badge>
                  </div>
                  <p className="text-sm font-medium text-foreground/80">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function MetricCard({ icon: Icon, label, value, trend }: any) {
  return (
    <div className="p-6 bg-white dark:bg-white/[0.02] border border-border/40 rounded-[2rem] space-y-4">
      <div className="flex items-center justify-between text-secondary/50">
        <Icon className="h-5 w-5" />
        <span className="text-[10px] font-black uppercase tracking-widest text-green-500">{trend}</span>
      </div>
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-secondary/60">{label}</p>
        <p className="text-4xl font-black text-foreground">{value}</p>
      </div>
    </div>
  );
}
