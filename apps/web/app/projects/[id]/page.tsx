"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useSearchParams, useRouter, usePathname } from "next/navigation";
import { 
  CheckCircle2, 
  Loader2, 
  AlertCircle, 
  Zap, 
  Activity,
  FileStack,
  Network,
  ClipboardList,
  LayoutGrid,
  ShieldCheck,
  TrendingUp,
  History,
  Target,
  FileText,
  MessageSquare,
  ArrowRight,
  Database,
  Cloud,
  Lock,
  Workflow,
  PlusCircle,
  Play,
  Globe,
  Search,
  ChevronRight,
  Boxes,
  Sparkles
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { getProject } from "@/lib/api/projects";
import { getWorkflowRun, startWorkflow } from "@/lib/api/workflows";
import { Badge, Button } from "@/components/ui";
import { ArtifactCenter } from "@/components/artifact-center";
import { MetisGuidePanel, type GuideQuickAction, type GuideRequest } from "@/components/metis-guide-panel";
import { StreamingConsole } from "@/components/StreamingConsole";
import { useTheme } from "@/lib/theme-context";
import { useMetisStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "requirements", label: "Requirements", icon: ClipboardList },
  { id: "patterns", label: "Patterns Chosen", icon: Network },
  { id: "architecture", label: "Architecture", icon: Workflow },
  { id: "risks", label: "Threat Modeling", icon: ShieldCheck },
  { id: "compliance", label: "Compliance", icon: Target },
  { id: "cost", label: "Cost Analysis", icon: TrendingUp },
  { id: "decisions", label: "Decisions (ADR)", icon: Boxes },
  { id: "delivery", label: "Delivery Plans", icon: FileStack },
];

export default function ProjectWorkspace() {
  const params = useParams();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useTheme();
  const isPresentationMode = useMetisStore((state) => state.isPresentationMode);
  const setPresentationMode = useMetisStore((state) => state.setPresentationMode);
  
  const activeTab = searchParams.get("tab") || "overview";
  const runId = searchParams.get("run");
  const hackathonMode = searchParams.get("hackathon") === "1";
  const projectId = params.id as string;
  const [guideRequest, setGuideRequest] = useState<GuideRequest | null>(null);
  
  const [currentRunId, setCurrentRunId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    return () => setPresentationMode(false);
  }, [setPresentationMode]);

  // Dynamic Tier Filtering
  const visibleTabs = useMemo(() => {
    return TABS; // All tabs are always visible for everyone!
  }, []);

  const setActiveTab = (tab: string) => {
    const newParams = new URLSearchParams(searchParams.toString());
    newParams.set("tab", tab);
    router.push(`${pathname}?${newParams.toString()}`);
  };

  const { data: project, isLoading: isProjectLoading } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject(projectId),
  });

  // Auto-select latest workflow run if none specified in URL
  const effectiveRunId = runId || (project?.workflow_runs?.[0]?.id ?? null);

  const { data: run, isLoading: isRunLoading } = useQuery({
    queryKey: ["workflowRun", effectiveRunId],
    queryFn: () => getWorkflowRun(effectiveRunId!),
    enabled: !!effectiveRunId,
  });

  // ALL hooks MUST be called before any early returns (React Rules of Hooks)
  const guideQuickActions = useMemo(
    () => buildGuideQuickActions(activeTab, project?.name ?? ""),
    [activeTab, project?.name]
  );

  if (isProjectLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!project) return null;

  const archScore = run?.health_score || 0;
  const complianceScore = 84;
  const riskScore = run?.security_score || 0;

  const triggerGuideExplain = (topic: string, prompt: string) => {
    setGuideRequest({
      mode: "contextual",
      topic,
      prompt,
      nonce: Date.now(),
    });
  };

  const handleRunPipeline = async () => {
    setIsRunning(true);
    try {
      const run = await startWorkflow(projectId);
      setCurrentRunId(run.id);
    } catch (error) {
      console.error('Failed to start run:', error);
      setIsRunning(false);
    }
  };

  const handleStreamComplete = () => {
    setIsRunning(false);
    setActiveTab("delivery");
  };

  const handleReplayPresentation = () => {
    const replayRunId = effectiveRunId || currentRunId;
    if (!replayRunId) return;
    setCurrentRunId(replayRunId);
    setIsRunning(true);
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Premium Workspace Header */}
      <header className={cn("px-8 py-6 bg-white/30 dark:bg-white/[0.01] border-b border-border/40 backdrop-blur-xl shrink-0", isPresentationMode && "px-6 py-4")}>
        <div className="max-w-[1800px] mx-auto space-y-5">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-3 mb-2">
                <Link href="/projects" className="text-xs font-bold text-secondary hover:text-primary transition-colors flex items-center gap-1">
                  Portfolio
                </Link>
                <ChevronRight className="h-3 w-3 text-secondary/40" />
                <span className="text-xs font-bold text-foreground">{project.name}</span>
              </div>
              <div className="flex items-center gap-3">
                <h1 className="text-4xl font-black tracking-tight text-foreground uppercase italic">{project.name}</h1>
                {project.is_demo && (
                  <Badge tone="primary">Demo</Badge>
                )}
              </div>
            </div>
            
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-6 px-6 py-4 bg-white/50 dark:bg-white/[0.02] border border-border/40 rounded-[2.5rem] shadow-sm">
                <ScoreItem label="Health" value={archScore} color="blue" />
                <div className="w-px h-10 bg-border/40" />
                <ScoreItem label="Compliance" value={`${complianceScore}%`} color="green" />
                <div className="w-px h-10 bg-border/40" />
                <ScoreItem label="Security" value={riskScore} color="amber" />
              </div>
              <div className="flex gap-4">
                {!isPresentationMode && (
                  <>
                    <Button size="xl" variant="outline" className="rounded-2xl gap-3 font-black uppercase tracking-widest text-xs border-border/40 h-16 px-8">
                      <History className="h-5 w-5" />
                      Run History
                    </Button>
                    <Button 
                      onClick={handleRunPipeline}
                      disabled={isRunning}
                      className="rounded-2xl gap-3 font-black uppercase tracking-widest text-xs h-16 px-8 bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-xl hover:scale-[1.02] active:scale-[0.98] transition-all"
                    >
                      <Zap className={cn("h-5 w-5", isRunning && "animate-pulse")} />
                      {isRunning ? 'Running...' : 'Run Pipeline'}
                    </Button>
                  </>
                )}
                <Button
                  size="xl"
                  variant={isPresentationMode ? "primary" : "outline"}
                  onClick={() => setPresentationMode(!isPresentationMode)}
                  className="rounded-2xl gap-3 font-black uppercase tracking-widest text-xs h-16 px-8"
                >
                  <Activity className="h-5 w-5" />
                  {isPresentationMode ? "Exit Presentation" : "Presentation Mode"}
                </Button>
              </div>
            </div>
          </div>

          {/* Workflow Sequence */}
          {!isPresentationMode && (
          <div className="hidden lg:flex items-center gap-2 overflow-x-auto pb-4 custom-scrollbar text-[10px] font-black uppercase tracking-widest text-secondary/40 whitespace-nowrap">
            <span className={cn("transition-colors", activeTab === "requirements" ? "text-primary" : "")}>Requirements</span>
            <ChevronRight className="h-3 w-3" />
            <span className={cn("transition-colors", activeTab === "patterns" ? "text-primary" : "")}>Patterns</span>
            <ChevronRight className="h-3 w-3" />
            <span className={cn("transition-colors", activeTab === "architecture" ? "text-primary" : "")}>Architecture</span>
            <ChevronRight className="h-3 w-3" />
            <span>Alternatives</span>
            <ChevronRight className="h-3 w-3" />
            <span className={cn("transition-colors", activeTab === "risks" ? "text-primary" : "")}>Risks</span>
            <ChevronRight className="h-3 w-3" />
            <span className={cn("transition-colors", activeTab === "risks" ? "text-primary" : "")}>Threats</span>
            <ChevronRight className="h-3 w-3" />
            <span className={cn("transition-colors", activeTab === "compliance" ? "text-primary" : "")}>Compliance</span>
            <ChevronRight className="h-3 w-3" />
            <span className={cn("transition-colors", activeTab === "cost" ? "text-primary" : "")}>Cost</span>
            <ChevronRight className="h-3 w-3" />
            <span className={cn("transition-colors", activeTab === "decisions" ? "text-primary" : "")}>ADRs</span>
            <ChevronRight className="h-3 w-3" />
            <span className={cn("transition-colors", activeTab === "delivery" ? "text-primary" : "")}>Delivery</span>
            <ChevronRight className="h-3 w-3" />
            <span className={cn("transition-colors", activeTab === "overview" ? "text-primary" : "")}>Traceability</span>
          </div>
          )}

          {/* Navigation Tabs */}
          {!isPresentationMode && (
          <nav className="flex items-center gap-2 p-1 bg-secondary/5 border border-border/40 rounded-[2rem] w-fit">
            {visibleTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 px-6 py-2.5 text-[11px] font-black uppercase tracking-widest transition-all rounded-[1.5rem]",
                  activeTab === tab.id 
                    ? "bg-white dark:bg-white/10 text-primary shadow-lg shadow-primary/5" 
                    : "text-secondary/60 hover:text-foreground hover:bg-white/5"
                )}
              >
                <tab.icon className={cn("h-4 w-4", activeTab === tab.id ? "text-primary" : "opacity-40")} />
                {tab.label}
              </button>
            ))}
          </nav>
          )}

          {isPresentationMode && (
            <div className="flex items-center justify-between rounded-[2rem] border border-border/40 bg-secondary/5 px-5 py-3">
              <div className="space-y-1">
                <p className="text-[10px] font-black uppercase tracking-[0.25em] text-secondary/50">Judge View</p>
                <p className="text-sm font-bold text-foreground">Canvas-only presentation mode with replay overlay.</p>
              </div>
              <Button onClick={handleReplayPresentation} className="gap-2 rounded-2xl">
                <Play className="h-4 w-4" />
                Replay Debate
              </Button>
            </div>
          )}
        </div>
      </header>

      {/* Workspace Content */}
      <main className="flex-1 overflow-y-auto custom-scrollbar bg-white/50 dark:bg-transparent">
        <div className="max-w-[1800px] mx-auto py-8 px-8">
          {!isPresentationMode && (
            <MetisGuidePanel
              projectId={projectId}
              runId={runId ?? undefined}
              request={guideRequest}
              quickActions={guideQuickActions}
              onRunRequest={setGuideRequest}
            />
          )}
          
          {currentRunId && !isPresentationMode && (
            <div className="mb-12">
              <StreamingConsole 
                runId={currentRunId}
                onComplete={handleStreamComplete}
                onError={() => setIsRunning(false)}
                hackathonMode={hackathonMode}
              />
            </div>
          )}

          {isPresentationMode && currentRunId && (
            <div className="pointer-events-none fixed right-6 top-32 z-40 w-[420px]">
              <div className="pointer-events-auto">
                <StreamingConsole
                  runId={currentRunId}
                  onComplete={handleStreamComplete}
                  onError={() => setIsRunning(false)}
                  hackathonMode={hackathonMode}
                />
              </div>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={isPresentationMode ? "presentation" : activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {isPresentationMode && <ArtifactCenter run={run || { artifacts: [] } as any} presentationMode />}
              {!isPresentationMode && (
                <>
              {activeTab === "overview" && <OverviewTab project={project} run={run} onExplain={triggerGuideExplain} />}
              {activeTab === "requirements" && <RequirementsTab project={project} run={run} onExplain={triggerGuideExplain} />}
              {activeTab === "patterns" && <PatternsTab project={project} run={run} onExplain={triggerGuideExplain} />}
              {activeTab === "architecture" && <ArchitectureReviewTab project={project} run={run} onExplain={triggerGuideExplain} />}
              {activeTab === "risks" && <ThreatModelingTab project={project} run={run} onExplain={triggerGuideExplain} />}
              {activeTab === "compliance" && <ComplianceReviewTab project={project} run={run} onExplain={triggerGuideExplain} />}
              {activeTab === "cost" && <CostAnalysisTab project={project} run={run} onExplain={triggerGuideExplain} />}
              {activeTab === "decisions" && <DecisionsTab project={project} run={run} onExplain={triggerGuideExplain} />}
              {activeTab === "delivery" && <ArtifactCenter run={run || { artifacts: [] } as any} />}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

// --- TAB COMPONENTS ---

function OverviewTab({ project, run, onExplain }: any) {
  return (
    <div className="grid grid-cols-12 gap-12">
      <div className="col-span-8 space-y-12">
        <section className="p-12 rounded-[3rem] bg-white dark:bg-white/[0.02] border border-border/40 space-y-8">
          <div className="space-y-4">
            <h3 className="text-3xl font-black tracking-tight text-foreground uppercase italic">Executive <span className="text-primary">Summary</span></h3>
            <p className="text-xl text-secondary font-medium leading-relaxed italic">
              {project.description || "Comprehensive system architecture focused on high availability and secure data orchestration."}
            </p>
          </div>
          
          <div className="grid grid-cols-2 gap-8 pt-8">
            <div className="p-8 rounded-[2rem] bg-primary/[0.03] border border-primary/10 space-y-4">
              <h4 className="text-xs font-black uppercase tracking-widest text-primary">Strategic Value</h4>
              <ul className="space-y-4">
                <li className="flex items-center gap-3 text-sm font-bold text-foreground/80">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Reduced Operational Overhead (30%)
                </li>
                <li className="flex items-center gap-3 text-sm font-bold text-foreground/80">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Multi-Region Resilience
                </li>
              </ul>
            </div>
            <div className="p-8 rounded-[2rem] bg-amber-500/[0.03] border border-amber-500/10 space-y-4">
              <h4 className="text-xs font-black uppercase tracking-widest text-amber-500">Risk Mitigation</h4>
              <ul className="space-y-4">
                <li className="flex items-center gap-3 text-sm font-bold text-foreground/80">
                  <ShieldCheck className="h-4 w-4 text-amber-500" />
                  End-to-End Encryption
                </li>
                <li className="flex items-center gap-3 text-sm font-bold text-foreground/80">
                  <ShieldCheck className="h-4 w-4 text-amber-500" />
                  Zero-Trust Networking
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section className="panel p-10 space-y-8">
          <div className="flex items-center justify-between">
            <h4 className="text-xl font-black uppercase tracking-tight">Artifact <span className="text-primary">Traceability</span> Map</h4>
            <Badge tone="primary" className="uppercase tracking-widest text-[10px]">End-to-End Verified</Badge>
          </div>
          <div className="flex items-center justify-between relative">
            <div className="absolute left-0 right-0 top-1/2 h-0.5 bg-border/40 -translate-y-1/2 z-0" />
            
            <div className="relative z-10 flex flex-col items-center gap-3 group">
              <div className="h-12 w-12 rounded-2xl bg-white dark:bg-white/[0.05] border border-border/40 flex items-center justify-center text-secondary group-hover:text-primary group-hover:border-primary/40 transition-all shadow-sm">
                <ClipboardList className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Requirement</span>
            </div>
            
            <div className="relative z-10 flex flex-col items-center gap-3 group">
              <div className="h-12 w-12 rounded-2xl bg-white dark:bg-white/[0.05] border border-border/40 flex items-center justify-center text-secondary group-hover:text-primary group-hover:border-primary/40 transition-all shadow-sm">
                <Network className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Pattern</span>
            </div>

            <div className="relative z-10 flex flex-col items-center gap-3 group">
              <div className="h-12 w-12 rounded-2xl bg-white dark:bg-white/[0.05] border border-border/40 flex items-center justify-center text-secondary group-hover:text-primary group-hover:border-primary/40 transition-all shadow-sm">
                <Workflow className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Architecture</span>
            </div>

            <div className="relative z-10 flex flex-col items-center gap-3 group">
              <div className="h-12 w-12 rounded-2xl bg-white dark:bg-white/[0.05] border border-border/40 flex items-center justify-center text-secondary group-hover:text-amber-500 group-hover:border-amber-500/40 transition-all shadow-sm">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Threat</span>
            </div>

            <div className="relative z-10 flex flex-col items-center gap-3 group">
              <div className="h-12 w-12 rounded-2xl bg-white dark:bg-white/[0.05] border border-border/40 flex items-center justify-center text-secondary group-hover:text-green-500 group-hover:border-green-500/40 transition-all shadow-sm">
                <Target className="h-5 w-5" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Control</span>
            </div>
          </div>
        </section>

        <section className="panel p-10 space-y-8">
          <h4 className="text-xl font-black uppercase tracking-tight">Active <span className="text-primary">Architecture</span> Node</h4>
          <div className="aspect-[21/9] rounded-3xl bg-secondary/5 flex items-center justify-center relative group overflow-hidden border border-border/40">
             <div className="grid grid-cols-3 gap-16 items-center relative z-10">
                <ArchNode icon={Globe} label="API Gateway" status="Optimized" active />
                <div className="flex flex-col gap-12">
                  <ArchNode icon={Workflow} label="Order Engine" status="Verified" active />
                  <ArchNode icon={Workflow} label="Inventory Sync" status="Review" />
                </div>
                <ArchNode icon={Database} label="Aurora Cluster" status="Scaling" active />
              </div>
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(37,99,235,0.05)_0%,transparent_70%)]" />
          </div>
        </section>
      </div>

      <div className="col-span-4 space-y-8">
        <section className="panel p-8 space-y-6">
          <h4 className="text-xs font-black uppercase tracking-widest text-secondary/40 italic">Technical DNA</h4>
          <div className="space-y-6">
            <InfraItem icon={Cloud} label="Provider" value="AWS Multi-Region" />
            <InfraItem icon={Database} label="Primary Store" value="Aurora PostgreSQL" />
            <InfraItem icon={Lock} label="Compliance" value="PCI DSS, SOC2" />
            <InfraItem icon={Workflow} label="Orchestration" value="EKS (Kubernetes)" />
          </div>
        </section>

        <section className="p-10 rounded-[3rem] bg-primary/[0.03] border border-primary/20 space-y-6 relative overflow-hidden group">
          <div className="flex items-center gap-4 text-primary relative z-10">
            <Sparkles className="h-5 w-5" />
            <h4 className="text-xs font-black uppercase tracking-[0.2em]">Metis Advisory</h4>
          </div>
          <p className="text-base text-secondary font-medium leading-relaxed relative z-10 italic">
            "Your data residency strategy for EU-WEST-1 is currently missing a cross-region backup policy. I've prepared a mitigation plan."
          </p>
          <Button
            variant="outline"
            className="w-full rounded-2xl gap-3 font-bold py-6 text-sm relative z-10 border-primary/20 hover:bg-primary/5"
            onClick={() => onExplain("Architecture Summary", "Explain this recommendation")}
          >
            View Recommendation <ArrowRight className="h-4 w-4" />
          </Button>
        </section>
      </div>
    </div>
  );
}

function RequirementsTab({ project, run, onExplain }: any) {
  return (
    <div className="space-y-12">
      <div className="flex items-end justify-between border-b border-border/40 pb-10">
        <div className="space-y-4">
          <Badge tone="primary" className="px-4 py-1.5 rounded-full text-[10px] font-black tracking-[0.3em] uppercase">Context Ingestion</Badge>
          <h3 className="text-4xl font-black tracking-tight uppercase italic">Requirements <span className="text-primary">Matrix</span></h3>
          <p className="text-xl text-secondary font-medium leading-relaxed max-w-2xl">
            Synthesizing stakeholder inputs into formalized technical constraints and objectives.
          </p>
        </div>
        <Button
          size="xl"
          className="rounded-2xl gap-3 font-bold px-8 h-16"
          onClick={() => onExplain("Requirements", "Explain these requirements")}
        >
          <MessageSquare className="h-5 w-5" />
          Explain This
        </Button>
      </div>

      <div className="grid grid-cols-12 gap-12">
        <div className="col-span-8 space-y-10">
          <RequirementField label="Business Problem" value={project.source_text} />
          <div className="grid grid-cols-2 gap-8">
            <div className="panel p-10 space-y-6">
              <h4 className="text-xs font-black uppercase tracking-widest text-primary italic">Functional Goals</h4>
              <ul className="space-y-4">
                <RequirementItem text="Real-time global synchronization" />
                <RequirementItem text="Multi-tenant isolation" />
                <RequirementItem text="Automated reconciliation" />
              </ul>
            </div>
            <div className="panel p-10 space-y-6">
              <h4 className="text-xs font-black uppercase tracking-widest text-amber-500 italic">Constraints</h4>
              <ul className="space-y-4">
                <RequirementItem text="PCI-DSS Compliance" />
                <RequirementItem text="99.999% Availability" />
                <RequirementItem text="GDPR Data Residency" />
              </ul>
            </div>
          </div>
        </div>
        <div className="col-span-4 space-y-8">
           <section className="panel p-8 space-y-6 bg-secondary/5">
            <h4 className="text-xs font-black uppercase tracking-widest text-secondary/40 italic">Extraction Metadata</h4>
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-secondary font-medium">Source Type</span>
                <span className="font-black text-foreground">DOCX / PDF</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-secondary font-medium">Entities Detected</span>
                <span className="font-black text-foreground">42</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-secondary font-medium">Confidence Score</span>
                <span className="font-black text-green-500">98.2%</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function PatternsTab({ project, run, onExplain }: any) {
  const patterns = run?.patterns || [
    { name: "PCI-DSS Segmentation", category: "Compliance", description: "Isolates cardholder data environment (CDE) from general compute." },
    { name: "Multi-Region Active/Active", category: "Resilience", description: "Ensures RTO near zero with synchronous replication across regions." },
    { name: "Zero-Trust Networking", category: "Security", description: "Requires mTLS for all service-to-service communication." },
    { name: "Event Sourcing", category: "Data Pattern", description: "Captures all state changes as an immutable sequence of events." }
  ];

  return (
    <div className="space-y-12">
      <div className="flex items-end justify-between border-b border-border/40 pb-10">
        <div className="space-y-4">
          <Badge tone="primary" className="px-4 py-1.5 rounded-full text-[10px] font-black tracking-[0.3em] uppercase">Engine Intelligence</Badge>
          <h3 className="text-4xl font-black tracking-tight uppercase italic">Selected <span className="text-primary">Patterns</span></h3>
          <p className="text-xl text-secondary font-medium leading-relaxed max-w-2xl">
            Architectural patterns dynamically injected into the context window before synthesis.
          </p>
        </div>
        <Button
          size="xl"
          className="rounded-2xl gap-3 font-bold px-8 h-16 shadow-xl shadow-primary/20"
          onClick={() => onExplain("Pattern Selection", "Why were these patterns chosen?")}
        >
          <Network className="h-5 w-5" />
          Explain Selection
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {patterns.map((pattern: any, i: number) => (
          <div key={i} className="p-8 rounded-[2.5rem] bg-white dark:bg-white/[0.02] border border-border/40 hover:border-primary/40 transition-all group">
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-black uppercase tracking-widest text-secondary/40">{pattern.category}</span>
              <Badge tone="primary">Injected</Badge>
            </div>
            <h4 className="text-xl font-black uppercase tracking-tight italic mb-3 text-foreground group-hover:text-primary transition-colors">
              {pattern.name}
            </h4>
            <p className="text-sm text-secondary font-medium leading-relaxed">{pattern.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ArchitectureReviewTab({ project, run, onExplain }: any) {
  const options = run?.alternatives || [
    {
      name: "Option A (Recommended)",
      description: "Optimized for balance between cost and performance.",
      estimated_cost: "~$1.2k",
      complexity: "Medium",
      operational_overhead: "Low",
      active: true
    },
    {
      name: "Option B (Cost Optimized)",
      description: "Minimum viable infrastructure for low-traffic scenarios.",
      estimated_cost: "~$400",
      complexity: "Low",
      operational_overhead: "Minimal"
    },
    {
      name: "Option C (Scalability Focus)",
      description: "High-availability setup with multi-region redundancy.",
      estimated_cost: "~$3.8k",
      complexity: "High",
      operational_overhead: "High"
    }
  ];

  return (
    <div className="space-y-12">
      <div className="flex items-end justify-between border-b border-border/40 pb-10">
        <div className="space-y-4">
          <Badge tone="primary" className="px-4 py-1.5 rounded-full text-[10px] font-black tracking-[0.3em] uppercase">Solution Review</Badge>
          <h3 className="text-4xl font-black tracking-tight uppercase italic">Architecture <span className="text-primary">Analysis</span></h3>
          <p className="text-xl text-secondary font-medium leading-relaxed max-w-2xl">
            AI-native validation of system topology, service orchestration, and data consistency.
          </p>
        </div>
        <div className="flex gap-4">
          <Button variant="outline" size="xl" className="rounded-2xl gap-3 font-bold px-8 h-16 border-border/40">
            <History className="h-5 w-5" />
            Compare Versions
          </Button>
          <Button
            size="xl"
            className="rounded-2xl gap-3 font-bold px-8 h-16 shadow-xl shadow-primary/20"
            onClick={() => onExplain("Architecture Recommendation", "Explain this recommendation")}
          >
            <Workflow className="h-5 w-5" />
            Explain This
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-12">
        {/* Alternatives & Options */}
        <div className="col-span-8 space-y-10">
          <div className="grid grid-cols-3 gap-6">
            {options.map((opt: any, i: number) => (
              <OptionCard 
                key={i}
                title={`Option ${String.fromCharCode(65 + i)}`} 
                label={opt.name} 
                desc={opt.description} 
                active={i === 0} 
              />
            ))}
          </div>

          <div className="panel p-10 space-y-8 bg-white dark:bg-white/[0.02]">
            <h4 className="text-xl font-black uppercase tracking-tight">Option Side-by-Side <span className="text-primary">Comparison</span></h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/40">
                    <th className="py-4 text-xs font-black uppercase tracking-widest text-secondary/40">Feature</th>
                    {options.map((opt: any, i: number) => (
                      <th key={i} className={cn("py-4 text-xs font-black uppercase tracking-widest", i === 0 ? "text-primary" : "text-secondary/60")}>
                        {opt.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="text-sm">
                  <tr className="border-b border-border/20 group hover:bg-secondary/5 transition-colors">
                    <td className="py-6 font-bold text-secondary/60 italic">Monthly Cost</td>
                    {options.map((opt: any, i: number) => (
                      <td key={i} className={cn("py-6 font-black italic", i === 0 ? "text-primary" : "text-foreground/60")}>{opt.estimated_cost}</td>
                    ))}
                  </tr>
                  <tr className="border-b border-border/20 group hover:bg-secondary/5 transition-colors">
                    <td className="py-6 font-bold text-secondary/60 italic">Complexity</td>
                    {options.map((opt: any, i: number) => (
                      <td key={i} className="py-6 font-medium text-foreground/60">{opt.complexity}</td>
                    ))}
                  </tr>
                  <tr className="border-b border-border/20 group hover:bg-secondary/5 transition-colors">
                    <td className="py-6 font-bold text-secondary/60 italic">Overhead</td>
                    {options.map((opt: any, i: number) => (
                      <td key={i} className="py-6 font-medium text-foreground/60">{opt.operational_overhead}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-span-4 space-y-8">
          <section className="panel p-8 space-y-6">
            <h4 className="text-xs font-black uppercase tracking-widest text-secondary/40 italic">Health Assessment</h4>
            <div className="space-y-6">
              <HealthProgress label="Reliability" value={run?.reliability_score || 0} />
              <HealthProgress label="Performance" value={run?.scalability_score || 0} />
              <HealthProgress label="Maintainability" value={run?.maintainability_score || 0} />
              <HealthProgress label="Security" value={run?.security_score || 0} />
            </div>
          </section>

          <section className="p-8 rounded-[2.5rem] bg-primary/[0.03] border border-primary/20 space-y-6">
            <h4 className="text-xs font-black uppercase tracking-widest text-primary">Recommendation Rationale</h4>
            <p className="text-sm text-secondary font-medium leading-relaxed italic">
              {run?.summary || "No rationale available for the current selection."}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

function DecisionsTab({ project, run, onExplain }: any) {
  const adrs = run?.adrs || [
    { id: "ADR-001", status: "Accepted", title: "Selection of Aurora Serverless for Primary Datastore", date: "June 12, 2026", author: "AI Architect" },
    { id: "ADR-002", status: "Accepted", title: "Event-Driven Communication via Amazon EventBridge", date: "June 12, 2026", author: "AI Architect" },
    { id: "ADR-003", status: "Proposed", title: "Migration to Next.js 16 for Frontend Core", date: "June 13, 2026", author: "System Admin" }
  ];

  return (
    <div className="space-y-12">
      <div className="flex items-end justify-between border-b border-border/40 pb-10">
        <div className="space-y-4">
          <Badge tone="primary" className="px-4 py-1.5 rounded-full text-[10px] font-black tracking-[0.3em] uppercase">Governance</Badge>
          <h3 className="text-4xl font-black tracking-tight uppercase italic">Architecture <span className="text-primary">Decisions</span></h3>
          <p className="text-xl text-secondary font-medium leading-relaxed max-w-2xl">
            Formalized Architecture Decision Records (ADRs) tracking the "why" behind the "what".
          </p>
        </div>
        <Button
          size="xl"
          className="rounded-2xl gap-3 font-bold px-8 h-16 shadow-xl shadow-primary/20"
          onClick={() => onExplain("Architecture Decision Record", "Explain this ADR")}
        >
          <PlusCircle className="h-5 w-5" />
          Explain This ADR
        </Button>
      </div>

      <div className="grid gap-6">
        {adrs.map((adr: any, i: number) => (
          <ADRCard 
            key={i}
            status={adr.status || "Accepted"}
            title={adr.title || adr.decision}
            date={adr.date || "Just now"}
            author={adr.author || "AI Architect"}
          />
        ))}
      </div>
    </div>
  );
}

function ThreatModelingTab({ project, run, onExplain }: any) {
  const threats = run?.threat_model?.threat_inventory || [
    { id: "T-001", title: "Unauthorized Access to API Gateway", severity: "Critical", mapping: "STRIDE: Spoofing", status: "Mitigated" },
    { id: "T-002", title: "SQL Injection in Order Search", severity: "High", mapping: "OWASP A1", status: "Open" },
    { id: "T-003", title: "DDoS on Public Endpoints", severity: "Medium", mapping: "STRIDE: Denial of Service", status: "Review" }
  ];

  return (
    <div className="space-y-12">
      <div className="flex items-end justify-between border-b border-border/40 pb-10">
        <div className="space-y-4">
          <Badge tone="primary" className="px-4 py-1.5 rounded-full text-[10px] font-black tracking-[0.3em] uppercase">Security First</Badge>
          <h3 className="text-4xl font-black tracking-tight uppercase italic text-amber-500">Threat <span className="text-foreground">Modeling</span></h3>
          <p className="text-xl text-secondary font-medium leading-relaxed max-w-2xl">
            Structured analysis using STRIDE/OWASP to identify and mitigate system vulnerabilities.
          </p>
        </div>
        <Button
          size="xl"
          className="rounded-2xl gap-3 font-bold px-8 h-16 border-amber-500/20 text-amber-500 hover:bg-amber-500/5"
          onClick={() => onExplain("Threat Model", "Explain this threat")}
        >
          <ShieldCheck className="h-5 w-5" />
          Explain This Threat
        </Button>
      </div>

      <div className="grid grid-cols-12 gap-12">
        <div className="col-span-8 space-y-8">
          <div className="panel p-8 space-y-6">
            <h4 className="text-lg font-black uppercase tracking-tight italic">Active Threat <span className="text-primary">Inventory</span></h4>
            <div className="space-y-4">
              {threats.map((threat: any, i: number) => (
                <ThreatRow 
                  key={i}
                  title={threat.title} 
                  severity={threat.severity} 
                  mapping={Array.isArray(threat.mapping) ? threat.mapping.join(", ") : threat.mapping} 
                  status={threat.status || "Open"} 
                />
              ))}
            </div>
          </div>
        </div>
        <div className="col-span-4">
          <div className="panel p-10 space-y-8 bg-secondary/5">
            <h4 className="text-xs font-black uppercase tracking-widest text-secondary/40 italic text-center">Security Posture</h4>
            <div className="aspect-square flex items-center justify-center relative">
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <p className="text-5xl font-black text-primary italic">{run?.security_score || 0}%</p>
                  <p className="text-[10px] font-black text-secondary uppercase tracking-[0.2em] mt-2">Resilience</p>
                </div>
              </div>
              <svg className="w-full h-full transform -rotate-90">
                <circle cx="50%" cy="50%" r="45%" fill="none" stroke="currentColor" strokeWidth="8" className="text-secondary/10" />
                <circle 
                  cx="50%" 
                  cy="50%" 
                  r="45%" 
                  fill="none" 
                  stroke="currentColor" 
                  strokeWidth="8" 
                  strokeDasharray="283" 
                  strokeDashoffset={283 - (283 * (run?.security_score || 0)) / 100} 
                  className="text-primary transition-all duration-1000" 
                />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CostAnalysisTab({ project, run, onExplain }: any) {
  const providers = run?.cost_breakdown ? Object.values(run.cost_breakdown) : [
    { provider: "AWS", monthly_total: 1240, annual_total: 14880, breakdown: { compute: 680, storage: 140, networking: 120, managed_services: 300 } },
    { provider: "Azure", monthly_total: 1380, annual_total: 16560, breakdown: { compute: 720, storage: 160, networking: 140, managed_services: 360 } },
    { provider: "GCP", monthly_total: 1190, annual_total: 14280, breakdown: { compute: 640, storage: 130, networking: 110, managed_services: 310 } }
  ];

  const activeProvider = providers[0] as any;

  return (
    <div className="space-y-12">
      <div className="flex items-end justify-between border-b border-border/40 pb-10">
        <div className="space-y-4">
          <Badge tone="primary" className="px-4 py-1.5 rounded-full text-[10px] font-black tracking-[0.3em] uppercase">Financial Intelligence</Badge>
          <h3 className="text-4xl font-black tracking-tight uppercase italic text-green-500">Cost <span className="text-foreground">Modeling</span></h3>
          <p className="text-xl text-secondary font-medium leading-relaxed max-w-2xl">
            Infrastructure cost projections across AWS, Azure, and GCP with optimization insights.
          </p>
        </div>
        <Button
          size="xl"
          className="rounded-2xl gap-3 font-bold px-8 h-16 border-green-500/20 text-green-500 hover:bg-green-500/5"
          onClick={() => onExplain("Cost Estimate", "Explain this cost estimate")}
        >
          <TrendingUp className="h-5 w-5" />
          Explain This Estimate
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-8">
        {providers.map((p: any, i: number) => (
          <CostProviderCard 
            key={i}
            provider={p.provider} 
            monthly={p.monthly_total} 
            annual={p.annual_total} 
            active={i === 0} 
          />
        ))}
      </div>

      <div className="panel p-10 space-y-10">
        <h4 className="text-2xl font-black uppercase tracking-tight italic">Monthly Cost <span className="text-primary">Drivers</span></h4>
        <div className="grid grid-cols-2 gap-16">
          <div className="space-y-8">
            <CostDriverItem label="Compute" value={activeProvider.breakdown.compute} total={activeProvider.monthly_total} />
            <CostDriverItem label="Databases / Managed" value={activeProvider.breakdown.managed_services} total={activeProvider.monthly_total} />
            <CostDriverItem label="Storage" value={activeProvider.breakdown.storage} total={activeProvider.monthly_total} />
            <CostDriverItem label="Networking" value={activeProvider.breakdown.networking} total={activeProvider.monthly_total} />
          </div>
          <div className="p-10 rounded-[3rem] bg-green-500/5 border border-green-500/20 space-y-6">
            <h5 className="text-xs font-black uppercase tracking-widest text-green-500">Optimization Insights</h5>
            <ul className="space-y-4">
              {activeProvider.optimization_opportunities?.map((opt: string, i: number) => (
                <li key={i} className="flex items-start gap-4 text-base font-bold text-foreground/80">
                  <CheckCircle2 className="h-5 w-5 text-green-500 mt-0.5" />
                  <span>{opt}</span>
                </li>
              )) || (
                <>
                  <li className="flex items-start gap-4 text-base font-bold text-foreground/80">
                    <CheckCircle2 className="h-5 w-5 text-green-500 mt-0.5" />
                    <span>Consolidate NAT Gateways (-$120/mo)</span>
                  </li>
                  <li className="flex items-start gap-4 text-base font-bold text-foreground/80">
                    <CheckCircle2 className="h-5 w-5 text-green-500 mt-0.5" />
                    <span>Switch to Graviton3 RDS (-$85/mo)</span>
                  </li>
                </>
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function ComplianceReviewTab({ project, run, onExplain }: any) {
  return (
    <div className="space-y-12">
      <div className="flex items-end justify-between border-b border-border/40 pb-10">
        <div className="space-y-4">
          <Badge tone="primary" className="px-4 py-1.5 rounded-full text-[10px] font-black tracking-[0.3em] uppercase">Enterprise Assurance</Badge>
          <h3 className="text-4xl font-black tracking-tight uppercase italic text-green-500">Compliance <span className="text-foreground">Audit</span></h3>
          <p className="text-xl text-secondary font-medium leading-relaxed max-w-2xl">
            Automated mapping of system components to regulatory frameworks and enterprise standards.
          </p>
        </div>
        <Button
          size="xl"
          className="rounded-2xl gap-3 font-bold px-8 h-16 border-green-500/20 text-green-500 hover:bg-green-500/5"
          onClick={() => onExplain("Compliance Finding", "Explain this compliance finding")}
        >
          <ShieldCheck className="h-5 w-5" />
          Explain This Finding
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-12">
        <ComplianceCard title="GDPR (EU Data Privacy)" progress={100} controls={14} gaps={0} />
        <ComplianceCard title="PCI-DSS Level 1" progress={84} controls={12} gaps={2} />
      </div>
    </div>
  );
}

// --- HELPER COMPONENTS ---

function ScoreItem({ label, value, color }: { label: string, value: string | number, color: string }) {
  const isZero = value === 0 || value === "0%";
  
  let colorClass = "text-foreground";
  if (color === "blue") colorClass = "text-primary";
  if (color === "green") colorClass = "text-green-500";
  if (color === "amber") colorClass = "text-amber-500";
  
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary/40 italic">{label}</span>
      <p className={cn(
        "text-3xl font-black tracking-tighter italic",
        isZero ? "text-secondary/20" : colorClass
      )}>
        {isZero ? "N/A" : value}
      </p>
    </div>
  );
}

function OptionCard({ title, label, desc, active }: any) {
  return (
    <div className={cn(
      "p-8 rounded-[2.5rem] border transition-all cursor-pointer",
      active 
        ? "bg-primary/5 border-primary shadow-xl shadow-primary/5" 
        : "bg-white dark:bg-white/[0.02] border-border/40 hover:border-primary/40"
    )}>
      <div className="flex items-center justify-between mb-4">
        <span className="text-xs font-black uppercase tracking-widest text-secondary/40">{title}</span>
        {active && <Badge tone="primary">Rec</Badge>}
      </div>
      <h5 className="text-xl font-black text-foreground mb-2 italic uppercase">{label}</h5>
      <p className="text-sm text-secondary font-medium leading-relaxed">{desc}</p>
    </div>
  );
}

function ComparisonRow({ label, a, b, c }: any) {
  return (
    <tr className="border-b border-border/20 group hover:bg-secondary/5 transition-colors">
      <td className="py-6 font-bold text-secondary/60 italic">{label}</td>
      <td className="py-6 font-black text-primary italic">{a}</td>
      <td className="py-6 font-medium text-foreground/60">{b}</td>
      <td className="py-6 font-medium text-foreground/60">{c}</td>
    </tr>
  );
}

function HealthProgress({ label, value }: any) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest">
        <span className="text-secondary/60">{label}</span>
        <span className="text-foreground">{value}%</span>
      </div>
      <div className="h-2 bg-secondary/10 rounded-full overflow-hidden">
        <div className="h-full bg-primary" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function ADRCard({ status, title, date, author }: any) {
  return (
    <div className="panel p-10 flex items-center justify-between group hover:border-primary/40 cursor-pointer transition-all">
      <div className="flex items-center gap-8">
        <div className={cn(
          "px-5 py-2 rounded-full text-[10px] font-black uppercase tracking-[0.2em] italic",
          status === "Accepted" ? "bg-green-500/10 text-green-500" : "bg-amber-500/10 text-amber-500"
        )}>
          {status}
        </div>
        <div className="space-y-1">
          <h5 className="text-lg font-black text-foreground group-hover:text-primary transition-colors uppercase italic">{title}</h5>
          <div className="flex items-center gap-4 text-[10px] font-bold text-secondary/40 uppercase tracking-widest">
            <span>{date}</span>
            <span>•</span>
            <span>{author}</span>
          </div>
        </div>
      </div>
      <ArrowRight className="h-6 w-6 text-secondary/20 group-hover:text-primary transition-all group-hover:translate-x-2" />
    </div>
  );
}

function ThreatRow({ title, severity, mapping, status }: any) {
  return (
    <div className="flex items-center justify-between p-6 rounded-[2rem] bg-white/50 dark:bg-white/[0.01] border border-border/40 group hover:border-amber-500/40 transition-all">
      <div className="flex items-center gap-6">
        <div className={cn(
          "h-3 w-3 rounded-full shadow-[0_0_12px_rgba(0,0,0,0.1)]",
          severity === "Critical" ? "bg-red-500 shadow-red-500/40" : severity === "High" ? "bg-orange-500 shadow-orange-500/40" : "bg-amber-500 shadow-amber-500/40"
        )} />
        <div className="space-y-1">
          <p className="text-base font-black text-foreground uppercase italic">{title}</p>
          <p className="text-[10px] font-black text-secondary/40 uppercase tracking-[0.2em]">{mapping}</p>
        </div>
      </div>
      <Badge className="rounded-full text-[10px] font-black uppercase tracking-widest border-border/40 px-4 py-1">
        {status}
      </Badge>
    </div>
  );
}

function CostProviderCard({ provider, monthly, annual, active }: any) {
  return (
    <div className={cn(
      "p-10 rounded-[3rem] border transition-all",
      active 
        ? "bg-white dark:bg-white/[0.05] border-primary shadow-2xl shadow-primary/10" 
        : "bg-white/30 dark:bg-white/[0.01] border-border/40 opacity-40 grayscale"
    )}>
      <div className="flex items-center justify-between mb-8">
        <h5 className="text-2xl font-black text-foreground italic uppercase tracking-tighter">{provider}</h5>
        {active && <Badge tone="primary">REC</Badge>}
      </div>
      <div className="space-y-2">
        <p className="text-4xl font-black text-foreground tracking-tighter italic">${monthly.toLocaleString()}<span className="text-sm font-bold text-secondary/40 italic">/mo</span></p>
        <p className="text-[10px] font-black text-secondary/60 tracking-[0.2em] uppercase italic">${annual.toLocaleString()}/yr</p>
      </div>
    </div>
  );
}

function CostDriverItem({ label, value, total }: any) {
  const percentage = (value / total) * 100;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs font-black uppercase tracking-widest italic">
        <span className="text-secondary/60">{label}</span>
        <span className="text-foreground">${value}</span>
      </div>
      <div className="h-2.5 bg-secondary/10 rounded-full overflow-hidden">
        <div className="h-full bg-primary" style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}

function RequirementField({ label, value }: any) {
  return (
    <div className="p-12 rounded-[3rem] bg-white dark:bg-white/[0.02] border border-border/40 space-y-4">
      <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary italic">{label}</p>
      <p className="text-2xl font-medium text-foreground leading-relaxed italic">{value}</p>
    </div>
  );
}

function RequirementItem({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-4 group">
      <div className="h-1.5 w-1.5 rounded-full bg-primary group-hover:scale-150 transition-all" />
      <span className="text-base font-bold text-secondary group-hover:text-foreground transition-colors">{text}</span>
    </div>
  );
}

function ArchNode({ icon: Icon, label, status, active }: any) {
  return (
    <div className={cn(
      "flex flex-col items-center gap-4 p-8 rounded-[2.5rem] border transition-all duration-500",
      active 
        ? "bg-white dark:bg-white/[0.05] border-primary/40 shadow-2xl shadow-primary/10 scale-110" 
        : "bg-secondary/5 border-transparent opacity-40 grayscale"
    )}>
      <div className={cn(
        "p-5 rounded-2xl shadow-lg",
        active ? "bg-primary text-white shadow-primary/20" : "bg-secondary/20 text-secondary"
      )}>
        <Icon className="h-8 w-8" />
      </div>
      <div className="text-center">
        <p className="text-sm font-black uppercase tracking-tighter text-foreground italic">{label}</p>
        <p className="text-[10px] font-black text-secondary/60 uppercase tracking-widest">{status}</p>
      </div>
    </div>
  );
}

function InfraItem({ icon: Icon, label, value }: any) {
  return (
    <div className="flex items-center gap-6 group">
      <div className="h-14 w-14 rounded-2xl bg-secondary/5 flex items-center justify-center text-secondary/40 group-hover:bg-primary/10 group-hover:text-primary transition-all">
        <Icon className="h-6 w-6" />
      </div>
      <div className="space-y-1">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary/40 italic">{label}</p>
        <p className="text-lg font-black text-foreground uppercase tracking-tight italic">{value}</p>
      </div>
    </div>
  );
}

function ComplianceCard({ title, progress, controls, gaps }: any) {
  return (
    <div className="panel p-12 space-y-10 bg-white dark:bg-white/[0.02]">
      <div className="flex items-center justify-between">
        <h4 className="text-2xl font-black uppercase tracking-tight italic">{title}</h4>
        <span className={cn(
          "text-4xl font-black italic",
          progress === 100 ? "text-green-500" : "text-amber-500"
        )}>{progress}%</span>
      </div>
      
      <div className="h-4 bg-secondary/10 rounded-full overflow-hidden">
        <div className={cn(
          "h-full transition-all duration-1000",
          progress === 100 ? "bg-green-500" : "bg-amber-500"
        )} style={{ width: `${progress}%` }} />
      </div>

      <div className="grid grid-cols-2 gap-12 pt-4">
        <div className="space-y-1 text-center">
          <p className="text-4xl font-black text-foreground italic">{controls}</p>
          <p className="text-[10px] font-black text-secondary/40 uppercase tracking-[0.2em]">Verified</p>
        </div>
        <div className="space-y-1 text-center">
          <p className="text-4xl font-black text-foreground italic">{gaps}</p>
          <p className="text-[10px] font-black text-secondary/40 uppercase tracking-[0.2em]">Gaps</p>
        </div>
      </div>
    </div>
  );
}

function buildGuideQuickActions(activeTab: string, projectName: string): GuideQuickAction[] {
  const shared = [
    {
      id: "project-risk",
      label: "Biggest Risk",
      topic: "Deployment Risk",
      prompt: "What is the biggest deployment risk?",
    },
    {
      id: "project-adr",
      label: "Explain ADR",
      topic: "Architecture Decision Record",
      prompt: "Explain this ADR",
    },
  ];

  const tabActions: Record<string, GuideQuickAction[]> = {
    overview: [
      {
        id: "overview-summary",
        label: "Explain Summary",
        topic: "Project Summary",
        prompt: `Explain the current architecture summary for ${projectName}`,
      },
      {
        id: "overview-score",
        label: "Explain Score",
        topic: "Health Score",
        prompt: "Explain this score",
      },
    ],
    requirements: [
      {
        id: "requirements-why",
        label: "Explain Requirements",
        topic: "Requirements",
        prompt: "Explain these requirements",
      },
      {
        id: "requirements-constraints",
        label: "Explain Constraints",
        topic: "Constraints",
        prompt: "Explain these constraints",
      },
    ],
    architecture: [
      {
        id: "architecture-recommendation",
        label: "Explain Recommendation",
        topic: "Architecture Recommendation",
        prompt: "Explain this recommendation",
      },
      {
        id: "architecture-alternative",
        label: "Why This Option",
        topic: "Architecture Alternatives",
        prompt: "What alternatives were considered?",
      },
    ],
    decisions: [
      {
        id: "decisions-adr",
        label: "Explain ADR",
        topic: "Architecture Decision Record",
        prompt: "Explain this ADR",
      },
      {
        id: "decisions-consequences",
        label: "Decision Impact",
        topic: "Decision Consequences",
        prompt: "What consequences should we plan for?",
      },
    ],
    risks: [
      {
        id: "risks-threat",
        label: "Explain Threat",
        topic: "Threat Model",
        prompt: "Explain this threat",
      },
      {
        id: "risks-controls",
        label: "Risk Controls",
        topic: "Security Controls",
        prompt: "Which control reduces this risk the most?",
      },
    ],
    cost: [
      {
        id: "cost-estimate",
        label: "Explain Cost",
        topic: "Cost Estimate",
        prompt: "Explain this cost estimate",
      },
      {
        id: "cost-driver",
        label: "Top Cost Driver",
        topic: "Cost Drivers",
        prompt: "Which service contributes most to cost?",
      },
    ],
    compliance: [
      {
        id: "compliance-finding",
        label: "Explain Finding",
        topic: "Compliance Finding",
        prompt: "Explain this compliance finding",
      },
      {
        id: "compliance-gap",
        label: "Top Gap",
        topic: "Compliance Gap",
        prompt: "Which compliance gap should we close first?",
      },
    ],
    artifacts: [
      {
        id: "artifacts-map",
        label: "Artifact Traceability",
        topic: "Artifacts",
        prompt: "Which artifact should I review next?",
      },
    ],
  };

  return [...(tabActions[activeTab] || tabActions.overview), ...shared];
}
