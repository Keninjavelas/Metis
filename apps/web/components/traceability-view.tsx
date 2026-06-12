"use client";

import { 
  ArrowRight, 
  Search, 
  Filter, 
  FileText, 
  Layout, 
  ShieldAlert, 
  Scale, 
  CheckSquare,
  ChevronRight,
  Link as LinkIcon
} from "lucide-react";
import { WorkflowRun } from "@/lib/api/workflows";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/utils";
import { useTheme } from "@/lib/theme-context";
import { motion } from "framer-motion";

interface TraceabilityViewProps {
  run: WorkflowRun;
}

export function TraceabilityView({ run }: TraceabilityViewProps) {
  const { paradigm } = useTheme();
  // Extract data from agent outputs
  const requirements = run.agent_outputs?.find(o => o.agent_name === "requirements")?.json_output?.functional_requirements || [];
  const services = run.agent_outputs?.find(o => o.agent_name === "architecture")?.json_output?.services || [];
  const risks = run.agent_outputs?.find(o => o.agent_name === "risks")?.json_output?.risks || [];
  const compliance = run.agent_outputs?.find(o => o.agent_name === "compliance")?.json_output?.frameworks || [];
  const tasks = run.agent_outputs?.find(o => o.agent_name === "delivery")?.json_output?.tasks || [];

  return (
    <div className="space-y-8 h-[calc(100vh-280px)] overflow-y-auto pr-4 custom-scrollbar">
      <header className="flex items-center justify-between">
        <div className="space-y-1">
          <h3 className={cn(
            "text-sm font-bold uppercase tracking-widest",
            paradigm === "synthesis" && "text-secondary"
          )}>Solution Lineage</h3>
          <p className={cn(
            "text-xs",
            paradigm === "synthesis" && "text-secondary"
          )}>Visualize how business requirements flow through architecture into implementation tasks.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className={cn(
              "absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5",
              "text-secondary"
            )} />
            <input 
              placeholder="Search lineage..."
              className={cn(
                "input-base pl-9 pr-4 py-1.5 text-xs w-64",
                paradigm === "synthesis" && "bg-surface border border-border rounded-lg text-foreground outline-none focus:border-primary transition-all"
              )}
            />
          </div>
          <Button variant="secondary" size="sm" className="h-8 gap-2">
            <Filter className="h-3.5 w-3.5" /> Filter
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-5 gap-4 relative">
        <LineageColumn title="Requirements" icon={FileText} items={requirements} color="text-primary" paradigm={paradigm} />
        <LineageColumn title="Architecture" icon={Layout} items={services.map((s: any) => s.name)} color="text-success" paradigm={paradigm} />
        <LineageColumn title="Risk" icon={ShieldAlert} items={risks.map((r: any) => r.title)} color="text-error" paradigm={paradigm} />
        <LineageColumn title="Compliance" icon={Scale} items={compliance.map((c: any) => c.name)} color="text-warning" paradigm={paradigm} />
        <LineageColumn title="Implementation" icon={CheckSquare} items={tasks.slice(0, 10)} color="text-primary" paradigm={paradigm} />
      </div>

      <section className={cn(
        "panel p-6",
        paradigm === "synthesis" && "bg-[#111827]"
      )}>
        <div className="flex items-center gap-2 mb-6">
          <LinkIcon className={cn(
            "h-4 w-4",
            "text-primary"
          )} />
          <h4 className={cn(
            "text-sm font-bold",
            paradigm === "synthesis" && "text-foreground"
          )}>Deep Traceability Mapping</h4>
        </div>
        
        <div className="space-y-4">
          {requirements.slice(0, 3).map((req: string, i: number) => (
            <div key={i} className="flex items-center gap-4 group">
              <TraceCard label={`REQ-${i + 1}`} content={req} tone="default" paradigm={paradigm} />
              <ArrowRight className={cn(
                "h-4 w-4 shrink-0",
                "text-secondary/30"
              )} />
              <TraceCard label={`SVC-${i + 1}`} content={services[i]?.name || "API Gateway"} tone="olive" paradigm={paradigm} />
              <ArrowRight className={cn(
                "h-4 w-4 shrink-0",
                "text-secondary/30"
              )} />
              <TraceCard label={`RSK-${i + 1}`} content={risks[i]?.title || "Insecure API endpoint"} tone="warm" paradigm={paradigm} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function TraceCard({ label, content, tone, paradigm }: any) {
  return (
    <div className={cn(
      "flex-1 p-4 border transition-all cursor-pointer group/card",
      paradigm === "synthesis" && "rounded-xl border-border bg-background hover:border-primary/50"
    )}>
      <div className="flex items-center justify-between mb-2">
        <Badge tone={tone}>{label}</Badge>
        <ChevronRight className={cn(
          "h-3 w-3 transition-transform group-hover/card:translate-x-1",
          "text-secondary"
        )} />
      </div>
      <p className={cn(
        "text-xs font-medium line-clamp-1",
        paradigm === "synthesis" && "text-foreground"
      )}>{content}</p>
    </div>
  );
}

function LineageColumn({ title, icon: Icon, items, color, paradigm }: any) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 px-2">
        <Icon className={cn("h-3.5 w-3.5", color)} />
        <span className={cn(
          "text-[10px] font-bold uppercase tracking-wider",
          "text-secondary"
        )}>{title}</span>
        <span className={cn(
          "ml-auto text-[10px] font-mono",
          "text-secondary/50"
        )}>{items.length}</span>
      </div>
      <div className="space-y-2">
        {items.length > 0 ? (
          items.slice(0, 6).map((item: any, i: number) => (
            <div 
              key={i} 
              className={cn(
                "p-3 border text-[10px] font-medium truncate transition-colors cursor-default",
                paradigm === "synthesis" && "rounded-lg border-border bg-surface text-foreground hover:border-primary/30"
              )}
              title={typeof item === 'string' ? item : JSON.stringify(item)}
            >
              {typeof item === 'string' ? item : `Task ${i + 1}`}
            </div>
          ))
        ) : (
          <div className={cn(
            "p-3 border border-dashed text-[10px] text-center italic",
            "border-border text-secondary/50"
          )}>
            Empty
          </div>
        )}
        {items.length > 6 && (
          <div className={cn(
            "text-center text-[9px] font-bold uppercase tracking-widest pt-1",
            "text-secondary"
          )}>
            + {items.length - 6} more
          </div>
        )}
      </div>
    </div>
  );
}

function Button({ children, variant = "primary", size = "md", className, ...props }: any) {
  const { paradigm } = useTheme();
  return (
    <button 
      className={cn(
        "inline-flex items-center justify-center font-semibold transition-all focus:outline-none disabled:opacity-50 disabled:pointer-events-none",
        paradigm === "synthesis" ? (
          variant === "primary" ? "bg-primary text-white hover:bg-primary-hover rounded-lg" : "border border-border bg-surface-elevated text-foreground hover:bg-border rounded-lg"
        ) : (
          variant === "primary" ? "bg-primary text-white hover:bg-primary-hover rounded-lg" : "border border-border bg-surface-elevated text-foreground hover:bg-border rounded-lg"
        ),
        size === "sm" ? "px-3 py-1.5 text-xs" : "px-5 py-2.5 text-sm",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
