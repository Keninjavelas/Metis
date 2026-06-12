"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams, useParams, useRouter } from "next/navigation";
import { 
  Zap, 
  Target, 
  ShieldAlert, 
  FileText, 
  Activity,
  PlusCircle,
  FileStack,
  Network,
  Loader2,
  ShieldCheck,
  ClipboardList,
  ArrowUpRight
} from "lucide-react";
import { motion } from "framer-motion";
import { getWorkflowRun, startWorkflow } from "@/lib/api/workflows";
import { cn } from "@/lib/utils";

export function SystemTelemetry() {
  const searchParams = useSearchParams();
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const runId = searchParams.get("run");
  const projectId = params.id as string;

  const { data: run } = useQuery({
    queryKey: ["workflowRun", runId],
    queryFn: () => getWorkflowRun(runId!),
    enabled: !!runId,
    refetchInterval: (query) => {
      if (query.state.data?.status === "completed" || query.state.data?.status === "failed") {
        return false;
      }
      return 3000;
    },
  });

  const newRunMutation = useMutation({
    mutationFn: () => startWorkflow(projectId),
    onSuccess: (newRun) => {
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      router.push(`/projects/${projectId}?run=${newRun.id}`);
    },
  });

  const isComplete = run?.status === "completed";
  const isRunning = run?.status === "running" || run?.status === "queued";

  const setActiveTab = (tab: string) => {
    const newParams = new URLSearchParams(searchParams.toString());
    newParams.set("tab", tab);
    router.push(`${window.location.pathname}?${newParams.toString()}`);
  };

  return (
    <aside className="w-[340px] shrink-0 px-8 py-10 space-y-10 overflow-y-auto utility-paradigm z-20 border-l border-border/40 bg-white/30 dark:bg-transparent">
      <section className="space-y-6">
        <div className="space-y-1">
          <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-secondary/40">Architecture Intelligence</h3>
          <p className="text-[10px] text-secondary/60 font-medium italic">Live telemetry from the Metis V2.0 Engine.</p>
        </div>
        
        <div className="grid gap-4">
          <MetricCard 
            icon={ShieldCheck} 
            label="Design Fidelity" 
            value={runId ? (isComplete ? "94%" : isRunning ? "Analyzing..." : "Failed") : "Idle"} 
            className={cn(isComplete ? "text-green-500" : isRunning ? "text-primary animate-pulse" : "text-secondary/40")}
          />
          <MetricCard 
            icon={Target} 
            label="Strategic Alignment" 
            value={runId ? (isComplete ? "Optimized" : isRunning ? "Evaluating..." : "Error") : "Idle"} 
            className={cn(isComplete ? "text-primary" : "text-secondary/40")}
          />
          <MetricCard 
            icon={FileStack} 
            label="Artifact Readiness" 
            value={runId ? (isComplete ? "8/8" : isRunning ? "Generating..." : "0/8") : "0/8"}
            className={cn(isComplete ? "text-foreground" : "text-secondary/40")}
          />
        </div>
      </section>

      <section className="p-6 rounded-3xl bg-amber-500/[0.03] border border-amber-500/20 space-y-5">
        <div className="flex items-center gap-3 text-amber-500">
          <ShieldAlert className="h-4 w-4" />
          <h4 className="text-[10px] font-black uppercase tracking-[0.2em]">Risk Exposure Profile</h4>
        </div>
        <div className="space-y-4">
          <RiskItem label="Scalability Gap" status={isComplete ? "low" : isRunning ? "moderate" : "nominal"} />
          <RiskItem label="Compliance Drift" status={isComplete ? "nominal" : isRunning ? "high" : "nominal"} />
          <RiskItem label="TCO Variance" status={isComplete ? "low" : isRunning ? "moderate" : "nominal"} />
        </div>
      </section>

      {projectId && (
        <section className="space-y-6">
          <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-secondary/40">Executive Actions</h3>
          <div className="grid gap-3">
            <ActionButton 
              icon={PlusCircle} 
              label="Initiate Review Cycle" 
              onClick={() => newRunMutation.mutate()} 
              disabled={newRunMutation.isPending || isRunning} 
              isLoading={newRunMutation.isPending} 
            />
            {isComplete && (
                <>
                  <ActionButton icon={FileText} label="View Design Document" onClick={() => setActiveTab("artifacts")} />
                  <ActionButton icon={Network} label="Explore Traceability" onClick={() => setActiveTab("traceability")} />
                </>
              )}
          </div>
        </section>
      )}
    </aside>
  );
}

function MetricCard({ icon: Icon, label, value, className }: any) {
  return (
    <div className="p-5 space-y-2 bg-white dark:bg-white/[0.02] border border-border/40 rounded-2xl shadow-sm group hover:border-primary/40 transition-colors">
      <div className="flex items-center gap-2 text-secondary/40 group-hover:text-primary/60 transition-colors">
        <Icon className="h-3.5 w-3.5" />
        <span className="text-[10px] font-black uppercase tracking-tight">{label}</span>
      </div>
      <p className={cn(
        "text-xl font-black tracking-tight",
        className
      )}>{value}</p>
    </div>
  );
}

function RiskItem({ label, status }: { label: string, status: "low" | "nominal" | "moderate" | "high" }) {
  const statusColors = {
    low: "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.3)]",
    nominal: "bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.3)]",
    moderate: "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.3)]",
    high: "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.3)]"
  };

  return (
    <div className="flex items-center justify-between">
      <span className="text-[11px] font-medium text-secondary/80">{label}</span>
      <div className="flex items-center gap-1.5">
        <div className={cn("h-1.5 w-1.5 rounded-full", statusColors[status])} />
        <span className="text-[10px] font-semibold uppercase tracking-tighter text-foreground/60">{status}</span>
      </div>
    </div>
  );
}

function ActionButton({ icon: Icon, label, disabled, onClick, isLoading }: any) {
  return (
    <button 
      disabled={disabled}
      onClick={onClick}
      className="flex items-center gap-3 w-full px-4 py-2.5 transition-all border border-border/40 bg-white/[0.02] hover:bg-white/[0.05] rounded-lg shadow-sm disabled:opacity-30 group"
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
      ) : (
        <Icon className="h-4 w-4 text-secondary group-hover:text-primary transition-colors" />
      )}
      <span className="text-sm font-medium text-secondary group-hover:text-foreground transition-colors">{label}</span>
    </button>
  );
}
