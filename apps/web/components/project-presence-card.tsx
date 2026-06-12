"use client";

import { motion } from "framer-motion";
import { Clock, TrendingUp, ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui";

export function ProjectPresenceCard({ project }: any) {
  // Mock data for presence
  const archScore = 85 + (project.name.length % 15);
  const complianceScore = 70 + (project.frameworks?.length || 0 * 5);
  
  return (
    <Link href={`/projects/${project.id}`}>
      <motion.div 
        whileHover={{ y: -8 }}
        className="group p-8 rounded-[2.5rem] bg-white dark:bg-white/[0.02] border border-border/40 hover:border-primary/40 transition-all flex flex-col gap-8 shadow-sm hover:shadow-xl hover:shadow-primary/5 h-full"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2 flex-1">
            <div className="flex items-center gap-3">
              <h3 className="text-2xl font-black text-foreground tracking-tight group-hover:text-primary transition-colors">{project.name}</h3>
              {project.is_demo && (
                <Badge tone="primary">Demo</Badge>
              )}
            </div>
            <p className="text-xs font-bold text-secondary/40 uppercase tracking-widest flex items-center gap-2">
              <Clock className="h-3 w-3" />
              Updated 2h ago
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-secondary/5 border border-border/40 group-hover:bg-primary/10 group-hover:border-primary/20 transition-all shrink-0">
            <TrendingUp className="h-5 w-5 text-secondary group-hover:text-primary" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8">
          <div className="space-y-1 p-6 rounded-3xl bg-secondary/5 border border-border/40">
            <span className="text-[10px] font-black text-secondary/40 uppercase tracking-widest">Architecture</span>
            <div className="flex items-baseline gap-1">
              <span className="text-4xl font-black text-foreground tabular-nums">{archScore}</span>
              <span className="text-xs text-secondary/40 font-bold">/100</span>
            </div>
          </div>
          <div className="space-y-1 p-6 rounded-3xl bg-secondary/5 border border-border/40">
            <span className="text-[10px] font-black text-secondary/40 uppercase tracking-widest">Compliance</span>
            <div className="flex items-baseline gap-1 text-green-500">
              <span className="text-4xl font-black tabular-nums">{complianceScore}%</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 mt-2">
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary/5 text-primary border border-primary/10">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="text-[10px] font-bold uppercase tracking-tight">SOC2 Ready</span>
          </div>
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/5 text-amber-500 border border-amber-500/10">
            <TrendingUp className="h-3.5 w-3.5" />
            <span className="text-[10px] font-bold uppercase tracking-tight">Risk: Med</span>
          </div>
        </div>

        <div className="mt-auto pt-6 border-t border-border/40 flex items-center justify-between group/btn">
          <span className="text-sm font-bold text-secondary group-hover:text-foreground transition-colors">Open Workspace</span>
          <div className="p-2 rounded-full bg-secondary/5 group-hover:bg-primary group-hover:text-white transition-all">
            <ArrowRight className="h-4 w-4" />
          </div>
        </div>
      </motion.div>
    </Link>
  );
}
