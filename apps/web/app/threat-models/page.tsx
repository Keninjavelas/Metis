"use client";

import { useState } from "react";
import { 
  ShieldCheck, 
  PlusCircle, 
  Search, 
  ArrowRight, 
  Target,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Globe,
  Zap,
  ArrowUpRight
} from "lucide-react";
import { Button, Input, Badge } from "@/components/ui";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const THREATS = [
  { id: "T-001", title: "Unauthorized Access to API Gateway", severity: "Critical", mapping: "STRIDE: Spoofing", status: "Mitigated", project: "Digital Banking" },
  { id: "T-002", title: "SQL Injection in Order Search", severity: "High", mapping: "OWASP A1", status: "Open", project: "E-Commerce" },
  { id: "T-003", title: "DDoS on Public Endpoints", severity: "Medium", mapping: "STRIDE: DoS", status: "Review", project: "Wealth Mgmt" },
  { id: "T-004", title: "Insecure Direct Object Reference (IDOR)", severity: "High", mapping: "OWASP A4", status: "Mitigated", project: "Payments Core" },
  { id: "T-005", title: "Exfiltration of PII Data via Egress", severity: "Critical", mapping: "STRIDE: Information Disclosure", status: "Open", project: "Healthcare Portal" },
];

export default function ThreatModelsPage() {
  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar bg-background">
      <div className="max-w-[1600px] mx-auto py-12 px-12 space-y-16">
        <header className="flex items-center justify-between border-b border-border/40 pb-8">
          <div className="space-y-1">
            <h1 className="text-4xl font-black tracking-tight text-foreground uppercase italic">
              Threat <span className="text-primary">Modeling</span> Center
            </h1>
            <p className="text-sm text-secondary font-medium italic">Strategic vulnerability management using STRIDE, OWASP, and enterprise compliance mapping.</p>
          </div>
          <div className="flex items-center gap-4">
            <Button variant="outline" className="rounded-2xl gap-3 font-bold px-8 h-14 border-border/40">
              <ShieldCheck className="h-5 w-5" />
              Security Audit
            </Button>
            <Button className="rounded-2xl gap-3 font-bold px-8 h-14 shadow-xl shadow-primary/20">
              <PlusCircle className="h-5 w-5" />
              Analyze Solution
            </Button>
          </div>
        </header>

        <section className="grid grid-cols-12 gap-12">
          {/* Main List */}
          <div className="col-span-8 space-y-8">
            <div className="grid grid-cols-3 gap-6">
              <StatsCard label="Critical Threats" value="12" color="red" trend="+2" />
              <StatsCard label="Mitigation Rate" value="84%" color="green" trend="+5.2%" />
              <StatsCard label="Compliance Score" value="91" color="blue" trend="Stable" />
            </div>

            <div className="flex items-center justify-between border-b border-border/40 pb-6">
              <h2 className="text-xl font-black uppercase tracking-tight italic">Active <span className="text-primary">Threat</span> Inventory</h2>
              <div className="flex gap-2">
                <Badge className="px-4 py-2 rounded-xl border-border/40 uppercase text-[9px] font-black tracking-widest">All</Badge>
                <Badge tone="primary" className="px-4 py-2 rounded-xl uppercase text-[9px] font-black tracking-widest">Critical</Badge>
                <Badge className="px-4 py-2 rounded-xl border-border/40 uppercase text-[9px] font-black tracking-widest">High</Badge>
              </div>
            </div>

            <div className="grid gap-4">
              {THREATS.map((threat) => (
                <div 
                  key={threat.id}
                  className="panel p-10 flex items-center justify-between group hover:border-primary/40 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-10">
                    <div className={cn(
                      "h-4 w-4 rounded-full",
                      threat.severity === "Critical" ? "bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.4)]" : 
                      threat.severity === "High" ? "bg-orange-500 shadow-[0_0_12px_rgba(249,115,22,0.4)]" : 
                      "bg-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.4)]"
                    )} />
                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-black text-secondary/40 italic uppercase tracking-widest">{threat.id}</span>
                        <h3 className="text-xl font-black text-foreground group-hover:text-primary transition-colors uppercase italic">{threat.title}</h3>
                      </div>
                      <div className="flex items-center gap-6 text-[10px] font-bold text-secondary/40 uppercase tracking-widest">
                        <span className="flex items-center gap-1.5 text-primary"><Target className="h-3 w-3" /> {threat.project}</span>
                        <span className="flex items-center gap-1.5"><Lock className="h-3 w-3" /> {threat.mapping}</span>
                        <Badge className="px-2 py-0.5 rounded-sm border-border/40 text-[8px]">{threat.status}</Badge>
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-6 w-6 text-secondary/20 group-hover:text-primary transition-all group-hover:translate-x-2" />
                </div>
              ))}
            </div>
          </div>

          {/* Sidebar Insights */}
          <aside className="col-span-4 space-y-10">
            <section className="panel p-10 space-y-8 bg-secondary/5 border-border/40">
              <h4 className="text-xs font-black uppercase tracking-[0.2em] text-secondary/40 italic text-center">Enterprise Risk Matrix</h4>
              <div className="aspect-square bg-white dark:bg-white/[0.02] border border-border/40 rounded-3xl p-6 relative">
                {/* Visual Matrix Mockup */}
                <div className="w-full h-full grid grid-cols-3 grid-rows-3 gap-2">
                  {[...Array(9)].map((_, i) => (
                    <div key={i} className={cn(
                      "rounded-lg transition-all",
                      i === 0 && "bg-red-500/40 border border-red-500/60 animate-pulse",
                      i === 1 && "bg-orange-500/20",
                      i === 2 && "bg-amber-500/10",
                      i > 2 && "bg-secondary/5"
                    )} />
                  ))}
                </div>
                <div className="absolute -left-6 top-1/2 -rotate-90 text-[8px] font-black uppercase tracking-widest text-secondary/40">Impact</div>
                <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[8px] font-black uppercase tracking-widest text-secondary/40">Likelihood</div>
              </div>
            </section>

            <section className="p-10 rounded-[3rem] bg-primary/[0.03] border border-primary/20 space-y-6 relative overflow-hidden group">
              <div className="flex items-center gap-4 text-primary relative z-10">
                <Zap className="h-5 w-5" />
                <h4 className="text-xs font-black uppercase tracking-[0.2em]">Metis Security AI</h4>
              </div>
              <p className="text-sm text-secondary font-medium leading-relaxed relative z-10 italic">
                "I've detected a recurring pattern of IDOR vulnerabilities in the Payments Core. I recommend enforcing a global AuthZ middleware across all Node.js services."
              </p>
              <Button variant="outline" className="w-full rounded-2xl gap-3 font-bold h-14 border-primary/20 hover:bg-primary/5 hover:text-primary transition-all relative z-10">
                Generate Policy <ArrowUpRight className="h-4 w-4" />
              </Button>
              <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-primary/10 blur-[60px] rounded-full group-hover:bg-primary/20 transition-all" />
            </section>
          </aside>
        </section>
      </div>
    </div>
  );
}

function StatsCard({ label, value, color, trend }: any) {
  return (
    <div className="panel p-8 space-y-3 bg-white dark:bg-white/[0.02] border-border/40">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-black uppercase tracking-widest text-secondary/40">{label}</span>
        <span className={cn(
          "text-[9px] font-black px-2 py-1 rounded-full uppercase tracking-tighter",
          trend.startsWith('+') ? "bg-red-500/10 text-red-500" : "bg-green-500/10 text-green-500"
        )}>{trend}</span>
      </div>
      <p className={cn(
        "text-4xl font-black tracking-tighter italic tabular-nums",
        color === "red" && "text-red-500",
        color === "green" && "text-green-500",
        color === "blue" && "text-primary",
      )}>{value}</p>
    </div>
  );
}
