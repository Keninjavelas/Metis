"use client";

import { useState } from "react";
import { 
  TrendingUp, 
  PlusCircle, 
  Search, 
  ArrowRight, 
  Target,
  FileText,
  DollarSign,
  CheckCircle2,
  Cloud,
  Globe,
  Zap,
  ArrowUpRight,
  BarChart3,
  PieChart,
  History
} from "lucide-react";
import { Button, Input, Badge } from "@/components/ui";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const COST_DATA = [
  { project: "Digital Banking", aws: 4200, azure: 4800, gcp: 3900, status: "Optimized", health: 94 },
  { project: "Payments Core", aws: 8500, azure: 9200, gcp: 8100, status: "Warning", health: 78 },
  { project: "Wealth Mgmt", aws: 2100, azure: 2400, gcp: 1950, status: "Optimized", health: 91 },
  { project: "Healthcare Portal", aws: 12400, azure: 13800, gcp: 11900, status: "Critical", health: 64 },
];

export default function CostAnalysisPage() {
  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar bg-background">
      <div className="max-w-[1600px] mx-auto py-12 px-12 space-y-16">
        <header className="flex items-center justify-between border-b border-border/40 pb-8">
          <div className="space-y-1">
            <h1 className="text-4xl font-black tracking-tight text-foreground uppercase italic">
              Cost & <span className="text-primary">Efficiency</span> Center
            </h1>
            <p className="text-sm text-secondary font-medium italic">Multi-cloud infrastructure cost modeling, projection, and automated optimization insights.</p>
          </div>
          <div className="flex items-center gap-4">
            <Button variant="outline" className="rounded-2xl gap-3 font-bold px-8 h-14 border-border/40">
              <History className="h-5 w-5" />
              History
            </Button>
            <Button className="rounded-2xl gap-3 font-bold px-8 h-14 shadow-xl shadow-primary/20">
              <DollarSign className="h-5 w-5" />
              Run Projection
            </Button>
          </div>
        </header>

        <section className="grid grid-cols-12 gap-12">
          {/* Main List */}
          <div className="col-span-8 space-y-12">
            <div className="grid grid-cols-3 gap-8">
              <TotalStatsCard label="Monthly Burn" value="$27.2k" trend="+4.2%" />
              <TotalStatsCard label="Annual Est." value="$326k" trend="+2.1%" />
              <TotalStatsCard label="Opt. Potential" value="$4.8k" trend="-12%" color="green" />
            </div>

            <div className="space-y-8">
              <div className="flex items-center justify-between border-b border-border/40 pb-6">
                <h2 className="text-2xl font-black uppercase tracking-tight italic">Portfolio <span className="text-primary">Cost</span> Matrix</h2>
                <div className="flex gap-4">
                  <Badge tone="primary" className="px-4 py-2 rounded-xl cursor-pointer">AWS</Badge>
                  <Badge className="px-4 py-2 rounded-xl cursor-pointer border-border/40">Azure</Badge>
                  <Badge className="px-4 py-2 rounded-xl cursor-pointer border-border/40">GCP</Badge>
                </div>
              </div>

              <div className="grid gap-6">
                {COST_DATA.map((item) => (
                  <div 
                    key={item.project}
                    className="panel p-10 flex items-center justify-between group hover:border-primary/40 transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-12">
                      <div className="space-y-1">
                        <h3 className="text-xl font-black text-foreground group-hover:text-primary transition-colors uppercase italic">{item.project}</h3>
                        <p className="text-[10px] font-black text-secondary/40 uppercase tracking-widest">Multi-Region Enterprise</p>
                      </div>
                      
                      <div className="w-px h-12 bg-border/40" />

                      <div className="space-y-1">
                        <p className="text-2xl font-black text-foreground tabular-nums">${item.aws.toLocaleString()}<span className="text-xs text-secondary/40">/mo</span></p>
                        <p className="text-[9px] font-black text-secondary/40 uppercase tracking-widest">Current Burn</p>
                      </div>

                      <div className="w-48 space-y-2">
                         <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-secondary/40">
                          <span>Efficiency</span>
                          <span className={cn(item.health > 80 ? "text-green-500" : "text-amber-500")}>{item.health}%</span>
                        </div>
                        <div className="h-1.5 bg-secondary/10 rounded-full overflow-hidden">
                          <div className={cn("h-full transition-all duration-1000", item.health > 80 ? "bg-green-500" : "bg-amber-500")} style={{ width: `${item.health}%` }} />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-8">
                       <Badge tone={item.status === "Optimized" ? "olive" : item.status === "Warning" ? "warm" : "primary"} className="px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest">
                        {item.status}
                      </Badge>
                      <ArrowRight className="h-6 w-6 text-secondary/20 group-hover:text-primary transition-all group-hover:translate-x-2" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sidebar Insights */}
          <aside className="col-span-4 space-y-10">
            <section className="p-10 rounded-[3rem] bg-white dark:bg-white/[0.02] border border-border/40 space-y-8 relative overflow-hidden">
              <div className="space-y-1">
                <h4 className="text-xs font-black uppercase tracking-[0.2em] text-secondary/40 italic">Cost Distribution</h4>
                <p className="text-lg font-black text-foreground uppercase italic">Service Breakdown</p>
              </div>
              
              <div className="space-y-6">
                <DistributionItem label="Compute (Fargate/EKS)" value={45} color="bg-primary" />
                <DistributionItem label="Databases (Aurora)" value={30} color="bg-blue-400" />
                <DistributionItem label="Storage (S3/EBS)" value={15} color="bg-indigo-400" />
                <DistributionItem label="Networking (NAT/Egress)" value={10} color="bg-secondary" />
              </div>
            </section>

            <section className="p-10 rounded-[3rem] bg-green-500/[0.03] border border-green-500/20 space-y-6 relative overflow-hidden group">
              <div className="flex items-center gap-4 text-green-500 relative z-10">
                <Zap className="h-5 w-5" />
                <h4 className="text-xs font-black uppercase tracking-[0.2em]">Efficiency AI</h4>
              </div>
              <p className="text-sm text-secondary font-medium leading-relaxed relative z-10 italic">
                "Healthcare Portal is currently over-provisioned in EU-CENTRAL-1. Moving to Graviton3 instances and enabling RDS Proxy could reduce monthly burn by $1.4k."
              </p>
              <Button variant="outline" className="w-full rounded-2xl gap-3 font-bold h-14 border-green-500/20 text-green-500 hover:bg-green-500/5 transition-all relative z-10">
                Apply Optimization <ArrowUpRight className="h-4 w-4" />
              </Button>
            </section>
          </aside>
        </section>
      </div>
    </div>
  );
}

function TotalStatsCard({ label, value, trend, color }: any) {
  return (
    <div className="panel p-10 space-y-4 bg-white dark:bg-white/[0.02] border-border/40">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary/40 italic">{label}</span>
        <span className={cn(
          "text-[10px] font-black px-2 py-1 rounded-full uppercase tracking-tighter",
          color === "green" ? "bg-green-500/10 text-green-500" : "bg-primary/10 text-primary"
        )}>{trend}</span>
      </div>
      <p className="text-5xl font-black tracking-tighter italic tabular-nums text-foreground">{value}</p>
    </div>
  );
}

function DistributionItem({ label, value, color }: any) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest italic">
        <span className="text-secondary/60">{label}</span>
        <span className="text-foreground">{value}%</span>
      </div>
      <div className="h-2 bg-secondary/10 rounded-full overflow-hidden">
        <div className={cn("h-full transition-all duration-1000", color)} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
