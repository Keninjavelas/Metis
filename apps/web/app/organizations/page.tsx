"use client";

import { 
  Building2, 
  Users, 
  ShieldCheck, 
  Globe, 
  Zap,
  MoreVertical,
  PlusCircle,
  ArrowUpRight,
  Target,
  FileStack,
  Search,
  CheckCircle2,
  AlertCircle
} from "lucide-react";
import { Button, Input, Badge } from "@/components/ui";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const ORG_STATS = [
  { label: "Active Solutions", value: "42", icon: Target, trend: "+12%" },
  { label: "Compliance Score", value: "94%", icon: ShieldCheck, trend: "+2.4%" },
  { label: "Arch Reviews", value: "128", icon: Zap, trend: "+18%" },
  { label: "Artifacts", value: "1.2k", icon: FileStack, trend: "+24%" },
];

const DEPARTMENTS = [
  { name: "Digital Banking", lead: "Sarah Jenkins", projects: 12, health: 94 },
  { name: "Payments Core", lead: "Michael Chen", projects: 8, health: 88 },
  { name: "Wealth Management", lead: "David Ross", projects: 15, health: 91 },
  { name: "Insurance Platform", lead: "Emma Wilson", projects: 7, health: 85 },
];

export default function OrganizationsPage() {
  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar">
      <div className="max-w-7xl mx-auto py-16 px-12 space-y-16">
        {/* Header */}
        <header className="flex items-end justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-primary font-bold tracking-widest text-[10px] uppercase">
              <Globe className="h-3 w-3" />
              Enterprise Governance
            </div>
            <h1 className="text-5xl font-black tracking-tight text-foreground uppercase">ACME Global <span className="text-secondary/40">Corp</span></h1>
            <p className="text-xl text-secondary font-medium max-w-2xl">
              Centralized architecture governance and strategic alignment across all business units.
            </p>
          </div>
          <Button size="xl" className="rounded-2xl gap-3 shadow-xl shadow-primary/20">
            <PlusCircle className="h-5 w-5" />
            Provision Unit
          </Button>
        </header>

        {/* Stats Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {ORG_STATS.map((stat, i) => (
            <motion.div 
              key={i}
              whileHover={{ y: -5 }}
              className="p-8 rounded-[2rem] bg-white dark:bg-white/[0.02] border border-border/40 space-y-4 group relative overflow-hidden"
            >
              <div className="flex items-center justify-between">
                <div className="p-3 rounded-xl bg-primary/5 text-primary group-hover:scale-110 transition-transform">
                  <stat.icon className="h-5 w-5" />
                </div>
                <span className="text-[10px] font-black text-green-500 bg-green-500/10 px-2 py-1 rounded-full uppercase tracking-tighter">{stat.trend}</span>
              </div>
              <div className="space-y-1">
                <p className="text-4xl font-black tracking-tighter text-foreground tabular-nums">{stat.value}</p>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary/40">{stat.label}</p>
              </div>
            </motion.div>
          ))}
        </section>

        {/* Main Content Grid */}
        <div className="grid grid-cols-12 gap-12">
          {/* Business Units List */}
          <section className="col-span-8 space-y-8">
            <div className="flex items-center justify-between border-b border-border/40 pb-6">
              <h2 className="text-xl font-bold tracking-tight text-foreground">Business Units</h2>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-secondary/40" />
                <Input placeholder="Filter units..." className="pl-10 h-10 w-64 bg-secondary/5 border-transparent focus:bg-transparent" />
              </div>
            </div>

            <div className="grid gap-4">
              {DEPARTMENTS.map((dept, i) => (
                <div 
                  key={i}
                  className="flex items-center justify-between p-6 rounded-3xl bg-white dark:bg-white/[0.02] border border-border/40 hover:border-primary/20 transition-all group cursor-pointer"
                >
                  <div className="flex items-center gap-6">
                    <div className="h-12 w-12 rounded-2xl bg-secondary/5 flex items-center justify-center font-black text-secondary/40 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                      {dept.name[0]}
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-lg font-black text-foreground">{dept.name}</h3>
                      <p className="text-xs font-bold text-secondary/40 uppercase tracking-widest">Lead: {dept.lead}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-12">
                    <div className="text-right space-y-1">
                      <p className="text-lg font-black text-foreground tabular-nums">{dept.projects}</p>
                      <p className="text-[9px] font-black uppercase tracking-widest text-secondary/40">Projects</p>
                    </div>
                    <div className="text-right space-y-1">
                      <p className={cn("text-lg font-black tabular-nums", dept.health > 90 ? "text-green-500" : "text-primary")}>
                        {dept.health}%
                      </p>
                      <p className="text-[9px] font-black uppercase tracking-widest text-secondary/40">Health</p>
                    </div>
                    <Button variant="outline" className="h-10 w-10 p-0 rounded-xl border-border/40">
                      <ArrowUpRight className="h-4 w-4 text-secondary/40" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Governance Panel */}
          <aside className="col-span-4 space-y-8">
            <section className="p-8 rounded-[2.5rem] bg-primary/[0.03] border border-primary/20 space-y-8 relative overflow-hidden">
              <div className="space-y-2 relative z-10">
                <div className="flex items-center gap-3 text-primary">
                  <ShieldCheck className="h-5 w-5" />
                  <h4 className="text-[11px] font-black uppercase tracking-[0.2em]">Compliance Baseline</h4>
                </div>
                <p className="text-sm text-secondary font-medium leading-relaxed">
                  ACME Global standard architectural compliance requirements for Q3 2024.
                </p>
              </div>

              <div className="space-y-4 relative z-10">
                <ComplianceItem label="SOC2 Type II" status="verified" />
                <ComplianceItem label="HIPAA Privacy" status="verified" />
                <ComplianceItem label="PCI DSS v4.0" status="pending" />
                <ComplianceItem label="GDPR Article 32" status="verified" />
              </div>

              {/* Decorative Arc Element */}
              <div className="absolute -top-10 -right-10 w-32 h-32 bg-primary/10 blur-[60px] rounded-full" />
            </section>

            <section className="p-8 rounded-[2.5rem] bg-white dark:bg-white/[0.02] border border-border/40 space-y-6">
              <h4 className="text-[11px] font-black uppercase tracking-[0.2em] text-secondary/40">Admin Actions</h4>
              <div className="grid gap-3">
                <Button variant="outline" className="w-full justify-start rounded-2xl h-14 px-6 gap-3 font-bold border-border/40 hover:bg-primary/5 hover:text-primary hover:border-primary/20 transition-all">
                  <Users className="h-5 w-5" />
                  Manage Global IAM
                </Button>
                <Button variant="outline" className="w-full justify-start rounded-2xl h-14 px-6 gap-3 font-bold border-border/40 hover:bg-primary/5 hover:text-primary hover:border-primary/20 transition-all">
                  <Zap className="h-5 w-5" />
                  Audit API Access
                </Button>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

function ComplianceItem({ label, status }: { label: string, status: "verified" | "pending" | "alert" }) {
  return (
    <div className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-white/5 border border-border/40 group hover:border-primary/40 transition-all">
      <span className="text-xs font-bold text-secondary group-hover:text-foreground transition-colors">{label}</span>
      {status === "verified" && <CheckCircle2 className="h-4 w-4 text-green-500" />}
      {status === "pending" && <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />}
      {status === "alert" && <AlertCircle className="h-4 w-4 text-red-500" />}
    </div>
  );
}
