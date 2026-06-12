"use client";

import { useState } from "react";
import { 
  Boxes, 
  PlusCircle, 
  Search, 
  ArrowRight, 
  History,
  FileText,
  MessageSquare,
  CheckCircle2,
  Clock,
  ArrowUpRight
} from "lucide-react";
import { Button, Input, Badge } from "@/components/ui";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const ADRS = [
  { id: "ADR-001", title: "Selection of Aurora Serverless for Primary Datastore", status: "Accepted", date: "June 12, 2026", author: "AI Architect", tags: ["Database", "Scalability"] },
  { id: "ADR-002", title: "Event-Driven Communication via Amazon EventBridge", status: "Accepted", date: "June 12, 2026", author: "AI Architect", tags: ["Integration", "Asynchronous"] },
  { id: "ADR-003", title: "Migration to Next.js 16 for Frontend Core", status: "Proposed", date: "June 13, 2026", author: "System Admin", tags: ["Frontend", "UX"] },
  { id: "ADR-004", title: "mTLS Enforcement for Internal Service Communication", status: "Accepted", date: "June 14, 2026", author: "Security Lead", tags: ["Security", "Zero Trust"] },
  { id: "ADR-005", title: "Adoption of GraphQL for Public API Gateway", status: "Rejected", date: "June 15, 2026", author: "API Team", tags: ["API", "Gateway"] },
];

export default function DecisionsPage() {
  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar bg-background">
      <div className="max-w-[1600px] mx-auto py-12 px-12 space-y-16">
        <header className="flex items-center justify-between border-b border-border/40 pb-8">
          <div className="space-y-1">
            <h1 className="text-4xl font-black tracking-tight text-foreground uppercase italic">
              Decision <span className="text-primary">Records</span> (ADR)
            </h1>
            <p className="text-sm text-secondary font-medium italic">Traceable architecture decision log with context, alternatives, and consequences.</p>
          </div>
          <div className="flex items-center gap-4">
             <Button variant="outline" className="rounded-2xl gap-3 font-bold px-8 h-14 border-border/40">
              <History className="h-5 w-5" />
              Change Log
            </Button>
            <Button className="rounded-2xl gap-3 font-bold px-8 h-14 shadow-xl shadow-primary/20">
              <PlusCircle className="h-5 w-5" />
              New Record
            </Button>
          </div>
        </header>

        <section className="grid grid-cols-12 gap-12">
          {/* Main List */}
          <div className="col-span-8 space-y-8">
            <div className="flex items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-secondary/40" />
                <Input placeholder="Search decisions..." className="pl-12 h-14 rounded-2xl bg-secondary/5 border-transparent focus:bg-transparent" />
              </div>
              <div className="flex gap-2">
                <Badge tone="primary" className="px-4 py-2 rounded-xl cursor-pointer">All</Badge>
                <Badge className="px-4 py-2 rounded-xl cursor-pointer border-border/40">Accepted</Badge>
                <Badge className="px-4 py-2 rounded-xl cursor-pointer border-border/40">Proposed</Badge>
              </div>
            </div>

            <div className="grid gap-4">
              {ADRS.map((adr) => (
                <div 
                  key={adr.id}
                  className="panel p-10 flex items-center justify-between group hover:border-primary/40 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-10">
                    <div className={cn(
                      "px-5 py-2 rounded-full text-[10px] font-black uppercase tracking-[0.2em] italic",
                      adr.status === "Accepted" ? "bg-green-500/10 text-green-500" : 
                      adr.status === "Proposed" ? "bg-amber-500/10 text-amber-500" : 
                      "bg-red-500/10 text-red-500"
                    )}>
                      {adr.status}
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-black text-primary italic uppercase tracking-widest">{adr.id}</span>
                        <h3 className="text-xl font-black text-foreground group-hover:text-primary transition-colors uppercase italic">{adr.title}</h3>
                      </div>
                      <div className="flex items-center gap-6 text-[10px] font-bold text-secondary/40 uppercase tracking-widest">
                        <span className="flex items-center gap-1.5"><Clock className="h-3 w-3" /> {adr.date}</span>
                        <span className="flex items-center gap-1.5"><FileText className="h-3 w-3" /> {adr.author}</span>
                        <div className="flex gap-2">
                          {adr.tags.map(tag => (
                            <span key={tag} className="px-2 py-0.5 bg-secondary/10 rounded-sm text-secondary/60">#{tag}</span>
                          ))}
                        </div>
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
            <section className="p-10 rounded-[3rem] bg-primary/[0.03] border border-primary/20 space-y-8 relative overflow-hidden group">
              <div className="flex items-center gap-4 text-primary relative z-10">
                <Boxes className="h-5 w-5" />
                <h4 className="text-xs font-black uppercase tracking-[0.2em]">Decision Analytics</h4>
              </div>
              
              <div className="grid grid-cols-2 gap-8 relative z-10">
                <div className="space-y-1">
                  <p className="text-4xl font-black text-foreground italic">14</p>
                  <p className="text-[10px] font-black text-secondary/40 uppercase tracking-widest">Accepted</p>
                </div>
                <div className="space-y-1">
                  <p className="text-4xl font-black text-foreground italic">3</p>
                  <p className="text-[10px] font-black text-secondary/40 uppercase tracking-widest">Open</p>
                </div>
              </div>

              <div className="space-y-4 relative z-10 pt-4">
                <h5 className="text-[10px] font-black uppercase tracking-widest text-secondary/40">Recent Activity</h5>
                <ActivityItem label="New Proposal" desc="GraphQL Gateway" time="2h ago" />
                <ActivityItem label="Decision Accepted" desc="Aurora Serverless" time="1d ago" />
              </div>

              <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-primary/10 blur-[60px] rounded-full group-hover:bg-primary/20 transition-all" />
            </section>

            <section className="p-10 rounded-[3rem] bg-white dark:bg-white/[0.02] border border-border/40 space-y-8">
               <div className="space-y-2">
                <h4 className="text-lg font-black uppercase tracking-tight italic">Metis <span className="text-primary">Intelligence</span></h4>
                <p className="text-sm text-secondary font-medium italic leading-relaxed">
                  "I've analyzed the last 5 decisions. There is a strong trend toward serverless infrastructure. Should I update the organization's architecture principles to reflect this?"
                </p>
              </div>
              <Button variant="outline" className="w-full rounded-2xl gap-3 font-bold h-14 border-border/40 hover:bg-primary/5 hover:text-primary transition-all">
                Update Principles <ArrowUpRight className="h-4 w-4" />
              </Button>
            </section>
          </aside>
        </section>
      </div>
    </div>
  );
}

function ActivityItem({ label, desc, time }: { label: string, desc: string, time: string }) {
  return (
    <div className="flex flex-col gap-1 border-l-2 border-primary/20 pl-4 py-1">
      <p className="text-[10px] font-black text-foreground uppercase tracking-tight">{label}</p>
      <p className="text-xs text-secondary font-medium">{desc}</p>
      <p className="text-[9px] text-secondary/40 font-bold uppercase">{time}</p>
    </div>
  );
}
