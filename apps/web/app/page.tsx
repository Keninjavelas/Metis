"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { 
  PlusCircle, 
  FolderRoot, 
  ShieldCheck, 
  FileStack, 
  ArrowRight, 
  Building2,
  ChevronRight,
  Clock,
  LayoutGrid,
  ClipboardCheck,
  Zap,
  CheckCircle2,
  TrendingUp,
  Search,
  History,
  Workflow,
  Database,
  Globe,
  Lock,
  MessageSquare,
  Activity,
  Layers,
  Sparkles,
  ArrowUpRight,
  Loader2
} from "lucide-react";
import { Button, Input, Badge } from "@/components/ui";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useTheme } from "@/lib/theme-context";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchProjects } from "@/lib/api";
import Link from "next/link";
import { ProjectPresenceCard } from "@/components/project-presence-card";
import { createProject } from "@/lib/api/projects";
import { startWorkflow } from "@/lib/api/workflows";
import { getDemoScenarios, createDemoProject, askAboutDemoScenario } from "@/lib/api/demo";
import type { GuideResponse } from "@/lib/api/guide";

const TEMPLATES = [
  { id: "fintech", label: "FinTech Platform", icon: Database, color: "blue", desc: "PCI-compliant ledgering & fraud detection." },
  { id: "healthcare", label: "Healthcare Portal", icon: ShieldCheck, color: "green", desc: "HIPAA-ready telehealth orchestration." },
  { id: "ecommerce", label: "E-Commerce", icon: Globe, color: "amber", desc: "Global marketplace & inventory sync." },
  { id: "saas", label: "Enterprise SaaS", icon: Layers, color: "purple", desc: "Multi-tenant B2B infrastructure." },
];

function ArchNode({ icon: Icon, label, status, active }: any) {
  return (
    <div className={cn(
      "flex flex-col items-center gap-4 p-6 rounded-[2rem] border transition-all duration-500",
      active 
        ? "bg-white dark:bg-white/[0.05] border-primary/40 shadow-lg shadow-primary/10 scale-110" 
        : "bg-secondary/5 border-transparent opacity-40"
    )}>
      <div className={cn(
        "p-4 rounded-2xl",
        active ? "bg-primary text-white" : "bg-secondary/20 text-secondary"
      )}>
        <Icon className="h-6 w-6" />
      </div>
      <div className="text-center">
        <p className="text-xs font-black uppercase tracking-tighter text-foreground">{label}</p>
        <p className="text-[9px] font-bold text-secondary/60">{status}</p>
      </div>
    </div>
  );
}

function HealthMetric({ label, value, trend }: { label: string, value: number, trend: string }) {
  return (
    <div className="p-6 space-y-3 bg-white dark:bg-white/[0.02] border border-border/40 rounded-[2rem] shadow-sm group hover:border-primary/40 transition-all">
      <div className="flex items-center justify-between text-secondary/40">
        <span className="text-[10px] font-black uppercase tracking-tight">{label}</span>
        <span className="text-[9px] font-bold text-green-500">{trend}</span>
      </div>
      <div className="flex items-end gap-2">
        <p className="text-3xl font-black tracking-tight text-foreground leading-none">{value}</p>
        <div className="flex-1 h-1.5 bg-secondary/10 rounded-full overflow-hidden mb-1">
          <div className="h-full bg-primary" style={{ width: `${value}%` }} />
        </div>
      </div>
    </div>
  );
}

function LaunchpadCard({ icon: Icon, label, desc, color, onClick }: any) {
  return (
    <button
      onClick={onClick}
      className="group text-left p-6 rounded-[2.5rem] bg-white dark:bg-white/[0.02] border border-border/40 hover:border-primary/40 transition-all relative overflow-hidden shadow-sm hover:shadow-xl"
    >
      <div className="flex items-center gap-5 relative z-10">
        <div className={cn(
          "p-4 rounded-2xl bg-secondary/5 group-hover:bg-primary/10 transition-colors",
          color === "blue" && "text-blue-500",
          color === "green" && "text-green-500",
          color === "amber" && "text-amber-500",
          color === "purple" && "text-purple-500",
        )}>
          <Icon className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-black text-foreground uppercase tracking-tight">{label}</h3>
          <p className="text-[11px] text-secondary font-medium leading-tight">{desc}</p>
        </div>
      </div>
    </button>
  );
}

export default function Home() {
  const router = useRouter();
  const { user, logout } = useTheme();
  const [showIntake, setShowIntake] = useState(false);
  const queryClient = useQueryClient();
  const [selectedScenarioId, setSelectedScenarioId] = useState<string | null>(null);
  const [scenarioQuestion, setScenarioQuestion] = useState("");
  const [scenarioGuideResponse, setScenarioGuideResponse] = useState<GuideResponse | null>(null);
  
  const { data: demoScenarios = [], isLoading: isLoadingScenarios } = useQuery({
    queryKey: ["demo-scenarios"],
    queryFn: getDemoScenarios,
    enabled: !!user,
  });
  
  const createDemoMutation = useMutation({
    mutationFn: (scenarioId: string) => createDemoProject(scenarioId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      router.push(`/projects/${data.id}`);
    }
  });

  const demoGuideMutation = useMutation({
    mutationFn: ({ scenarioId, question }: { scenarioId: string; question: string }) =>
      askAboutDemoScenario(scenarioId, question),
    onSuccess: (data) => {
      setScenarioGuideResponse(data);
    }
  });

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!user) {
      router.push("/login");
    }
  }, [user, router]);

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
    enabled: !!user,
  });

  if (!user) return null;

  const activeProject = projects[0]; // Use the most recent project for the focal visual
  const selectedScenario = demoScenarios.find((scenario) => scenario.id === selectedScenarioId) || null;

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar bg-background">
      <div className="max-w-[1800px] mx-auto py-12 px-12 space-y-16">
        {/* Executive Context Strip */}
        <header className="flex items-center justify-between border-b border-border/40 pb-8">
          <div className="flex items-center gap-6">
            <div className="space-y-1">
              <h1 className="text-4xl font-black tracking-tight text-foreground uppercase italic">
                Solution Engineering <span className="text-primary">Workspace</span>
              </h1>
              <div className="flex items-center gap-6 text-xs font-bold uppercase tracking-widest text-secondary/40">
                <span className="flex items-center gap-2"><FolderRoot className="h-4 w-4" /> 12 Solutions</span>
                <span className="flex items-center gap-2"><Workflow className="h-4 w-4" /> 41 Architectures</span>
                <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> 7 Compliance</span>
                <span className="flex items-center gap-2"><Zap className="h-4 w-4" /> 91 Health Score</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Button variant="outline" size="sm" className="rounded-xl font-bold h-12 px-6 border-border/40 hover:bg-secondary/5 text-base">
              <History className="h-4 w-4 mr-2" /> Activity
            </Button>
            <Button size="sm" className="rounded-xl font-bold h-12 px-8 gap-2 shadow-xl shadow-primary/20 text-base" onClick={() => setShowIntake(true)}>
              <PlusCircle className="h-4 w-4" /> New Architecture
            </Button>
          </div>
        </header>

        {/* Architecture Review & Strategic Analysis */}
        <section className="grid grid-cols-12 gap-12">
          <div className="col-span-9 space-y-10">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <h2 className="text-2xl font-black tracking-tight text-foreground uppercase italic">Active <span className="text-primary">Portfolio</span> Analysis</h2>
                <p className="text-sm text-secondary font-medium italic">Comprehensive health and risk assessment across active projects.</p>
              </div>
              {activeProject && (
                <Link href={`/projects/${activeProject.id}`} className="text-xs font-black uppercase tracking-widest text-primary hover:underline flex items-center gap-1">
                  Open Detailed Workspace <ArrowUpRight className="h-4 w-4" />
                </Link>
              )}
            </div>

            {/* Main Visual Workspace */}
            <div className="aspect-[21/9] rounded-[3rem] bg-white dark:bg-white/[0.02] border border-border/40 p-16 relative overflow-hidden group shadow-2xl">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(37,99,235,0.07)_0%,transparent_70%)]" />
              
              <div className="relative z-10 w-full h-full flex items-center justify-between gap-12">
                {/* Left: Health Scores */}
                <div className="w-1/4 grid gap-6">
                  <HealthMetric label="Architecture Health" value={91} trend="+2.4%" />
                  <HealthMetric label="Security Posture" value={84} trend="+1.2%" />
                  <HealthMetric label="Scalability" value={98} trend="+0.5%" />
                </div>

                {/* Center: System Synthesis */}
                <div className="flex-1 flex items-center justify-center">
                  <div className="grid grid-cols-3 gap-20 items-center">
                    <ArchNode icon={Globe} label="API Gateway" status="Optimized" active />
                    <div className="flex flex-col gap-16">
                      <ArchNode icon={Workflow} label="Order Engine" status="Verified" active />
                      <ArchNode icon={Workflow} label="Inventory Sync" status="Review" />
                    </div>
                    <ArchNode icon={Database} label="Aurora Cluster" status="Scaling" active />
                  </div>
                </div>

                {/* Right: Risk & Cost Summary */}
                <div className="w-1/4 space-y-8">
                  <div className="p-6 rounded-3xl bg-red-500/5 border border-red-500/20 space-y-4">
                    <div className="flex items-center gap-2 text-red-500">
                      <ShieldCheck className="h-4 w-4" />
                      <span className="text-[10px] font-black uppercase tracking-widest">Critical Risks</span>
                    </div>
                    <ul className="space-y-3">
                      <li className="text-[11px] font-bold text-foreground/80">• Cross-region latency in DB sync</li>
                      <li className="text-[11px] font-bold text-foreground/80">• Unmitigated SQL injection risk</li>
                    </ul>
                  </div>

                  <div className="p-6 rounded-3xl bg-primary/5 border border-primary/20 space-y-4">
                    <div className="flex items-center gap-2 text-primary">
                      <TrendingUp className="h-4 w-4" />
                      <span className="text-[10px] font-black uppercase tracking-widest">Cost Estimate</span>
                    </div>
                    <div className="space-y-1">
                      <p className="text-2xl font-black text-foreground">$12.4k<span className="text-xs font-bold text-secondary/40">/mo</span></p>
                      <p className="text-[10px] font-bold text-green-500">-12% Optimization Potential</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="absolute bottom-10 left-1/2 -translate-x-1/2 px-10 py-4 bg-background/80 backdrop-blur-md rounded-3xl border border-border/40 flex items-center gap-10">
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-black uppercase tracking-widest text-secondary/40">Architecture Fidelity</span>
                  <span className="text-sm font-black text-primary">94%</span>
                </div>
                <div className="w-px h-6 bg-border/40" />
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-black uppercase tracking-widest text-secondary/40">Traceability Index</span>
                  <span className="text-sm font-black text-green-500">100%</span>
                </div>
                <div className="w-px h-6 bg-border/40" />
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-black uppercase tracking-widest text-secondary/40">ADR Count</span>
                  <span className="text-sm font-black text-foreground">14</span>
                </div>
              </div>
            </div>
          </div>

          {/* Solution Launchpad */}
          <div className="col-span-3 space-y-10">
            <div className="space-y-1">
              <h2 className="text-2xl font-black tracking-tight text-foreground uppercase italic">New <span className="text-primary">Solution</span></h2>
              <p className="text-sm text-secondary font-medium italic">Initialize from enterprise patterns.</p>
            </div>
            
            <div className="grid gap-5">
              <LaunchpadCard 
                icon={Database} 
                label="FinTech Platform" 
                desc="PCI-compliant ledgering & fraud detection." 
                color="blue"
                onClick={() => setShowIntake(true)}
              />
              <LaunchpadCard 
                icon={ShieldCheck} 
                label="Healthcare Portal" 
                desc="HIPAA-ready telehealth orchestration." 
                color="green"
                onClick={() => setShowIntake(true)}
              />
              <LaunchpadCard 
                icon={Globe} 
                label="Global E-Commerce" 
                desc="Multi-region marketplace & inventory." 
                color="amber"
                onClick={() => setShowIntake(true)}
              />
              <LaunchpadCard 
                icon={Layers} 
                label="Enterprise SaaS" 
                desc="Multi-tenant B2B infrastructure." 
                color="purple"
                onClick={() => setShowIntake(true)}
              />
            </div>

            <section className="p-10 rounded-[3rem] bg-primary/[0.03] border border-primary/20 space-y-6 relative overflow-hidden group">
              <div className="flex items-center gap-4 text-primary relative z-10">
                <Sparkles className="h-5 w-5" />
                <h4 className="text-xs font-black uppercase tracking-[0.2em]">Architecture Review AI</h4>
              </div>
              <p className="text-sm text-secondary font-medium leading-relaxed relative z-10 italic">
                "Based on the latest AWS Well-Architected updates, I recommend reviewing the backup strategy for your RDS clusters."
              </p>
              <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-primary/10 blur-[60px] rounded-full group-hover:bg-primary/20 transition-all" />
            </section>
          </div>
        </section>

        {/* Explore Metis Section */}
        <section className="space-y-8">
          <div className="flex items-center justify-between border-b border-border/40 pb-6">
            <div className="space-y-1">
              <h2 className="text-2xl font-black tracking-tight text-foreground uppercase italic">Explore <span className="text-primary">Metis</span></h2>
              <p className="text-sm text-secondary font-medium italic">Pick a demo to see the complete workflow in action.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {isLoadingScenarios ? (
              Array(3).fill(0).map((_, i) => (
                <div key={i} className="h-64 rounded-3xl bg-white/[0.02] border border-border/40 animate-pulse" />
              ))
            ) : demoScenarios.map((scenario) => (
              <div
                key={scenario.id}
                className="text-left p-8 rounded-[2.5rem] bg-white dark:bg-white/[0.02] border border-border/40 hover:border-primary/40 transition-all relative overflow-hidden group"
              >
                <div className="flex flex-col gap-6">
                  <div className="space-y-2">
                    <h3 className="text-lg font-black text-foreground uppercase italic">{scenario.title}</h3>
                    <p className="text-xs font-bold text-secondary/60 uppercase tracking-widest">{scenario.subtitle}</p>
                  </div>
                  
                  <p className="text-sm text-secondary font-medium leading-relaxed">{scenario.description}</p>
                  
                  <div className="flex flex-wrap gap-2">
                    {scenario.tags.map((tag, i) => (
                      <Badge key={i} className="px-3 py-1 rounded-full text-[9px] font-bold uppercase tracking-widest border border-border/40">{tag}</Badge>
                    ))}
                  </div>
                  
                  <div className="flex items-center justify-between pt-2">
                    <div className="flex items-center gap-3">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="gap-2 rounded-xl"
                        onClick={(event) => {
                          setSelectedScenarioId(scenario.id);
                          setScenarioQuestion("Explain this demo scenario");
                          demoGuideMutation.mutate({
                            scenarioId: scenario.id,
                            question: "Explain this demo scenario",
                          });
                        }}
                      >
                        <MessageSquare className="h-4 w-4" />
                        Explain Scenario
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2 rounded-xl border-border/40 hover:bg-secondary/5"
                        disabled={createDemoMutation.isPending}
                        onClick={() => createDemoMutation.mutate(scenario.id)}
                      >
                        {createDemoMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                        Launch Demo
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                    {scenario.show_first && (
                      <Badge tone="primary">Start Here</Badge>
                    )}
                  </div>
                </div>
                
                <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-primary/10 blur-[60px] rounded-full group-hover:bg-primary/20 transition-all" />
              </div>
            ))}
          </div>

          {selectedScenario && (
            <section className="rounded-[2.5rem] border border-primary/20 bg-primary/[0.03] p-8 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <Badge tone="primary">Metis Guide</Badge>
                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary/50">Demo Scenario Intelligence</span>
                  </div>
                  <h3 className="text-2xl font-black tracking-tight uppercase italic text-foreground">
                    {selectedScenario.title}
                  </h3>
                  <p className="text-sm text-secondary font-medium">{selectedScenario.subtitle}</p>
                </div>
                <Button
                  variant="outline"
                  className="rounded-2xl"
                  onClick={() => createDemoMutation.mutate(selectedScenario.id)}
                  disabled={createDemoMutation.isPending}
                >
                  {createDemoMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  Launch This Demo
                </Button>
              </div>

              <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr]">
                <div className="space-y-4">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary/50">
                    Ask About This Scenario
                  </label>
                  <textarea
                    value={scenarioQuestion}
                    onChange={(event) => setScenarioQuestion(event.target.value)}
                    className="w-full min-h-[140px] p-5 rounded-[2rem] bg-white border border-border/40 outline-none transition-all text-base resize-none"
                    placeholder="Explain this demo scenario"
                  />
                  <div className="flex flex-wrap gap-3">
                    {[
                      "Explain this demo scenario",
                      "Which risks are most important in this scenario?",
                      "Which compliance requirements shape this design?",
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className="rounded-full border border-border/40 bg-white px-4 py-2 text-[10px] font-black uppercase tracking-[0.16em] text-foreground hover:border-primary/40 hover:text-primary transition-all"
                        onClick={() => {
                          setScenarioQuestion(preset);
                          demoGuideMutation.mutate({ scenarioId: selectedScenario.id, question: preset });
                        }}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <Button
                    className="rounded-2xl gap-2"
                    onClick={() => demoGuideMutation.mutate({ scenarioId: selectedScenario.id, question: scenarioQuestion || "Explain this demo scenario" })}
                    disabled={demoGuideMutation.isPending}
                  >
                    {demoGuideMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    Ask Metis Guide
                  </Button>
                </div>

                <div className="rounded-[2rem] bg-white border border-border/40 p-6 min-h-[280px]">
                  {demoGuideMutation.isPending ? (
                    <div className="h-full flex items-center justify-center gap-3 text-sm text-secondary font-medium">
                      <Loader2 className="h-5 w-5 animate-spin text-primary" />
                      Building a grounded explanation from the demo scenario...
                    </div>
                  ) : scenarioGuideResponse ? (
                    <div className="space-y-5">
                      <div className="space-y-2">
                        <h4 className="text-xl font-black tracking-tight text-foreground">{scenarioGuideResponse.title}</h4>
                        <p className="text-sm text-secondary leading-relaxed">{scenarioGuideResponse.answer}</p>
                      </div>
                      {scenarioGuideResponse.key_points.length > 0 && (
                        <ul className="space-y-2">
                          {scenarioGuideResponse.key_points.map((point) => (
                            <li key={point} className="rounded-2xl bg-secondary/5 px-4 py-3 text-sm font-medium text-foreground/85">
                              {point}
                            </li>
                          ))}
                        </ul>
                      )}
                      {scenarioGuideResponse.suggested_questions.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {scenarioGuideResponse.suggested_questions.map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              className="rounded-full border border-primary/20 bg-primary/5 px-3 py-2 text-[10px] font-black uppercase tracking-[0.14em] text-primary hover:bg-primary/10"
                              onClick={() => {
                                setScenarioQuestion(suggestion);
                                demoGuideMutation.mutate({ scenarioId: selectedScenario.id, question: suggestion });
                              }}
                            >
                              {suggestion}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center gap-3">
                      <MessageSquare className="h-6 w-6 text-primary" />
                      <p className="text-sm font-bold text-foreground">Use Metis Guide to understand what this demo showcases.</p>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </section>
        
        {/* Recent Portfolio Section */}
        <section className="space-y-8">
          <div className="flex items-center justify-between border-b border-border/40 pb-6">
            <div className="flex items-center gap-3">
              <LayoutGrid className="h-5 w-5 text-secondary" />
              <h2 className="text-xl font-bold tracking-tight text-foreground uppercase italic">Solution <span className="text-primary">Portfolio</span></h2>
            </div>
            <Link href="/projects" className="text-[10px] font-black uppercase tracking-widest text-primary hover:underline flex items-center gap-1">
              View All 12 Projects <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {isLoading ? (
              Array(3).fill(0).map((_, i) => (
                <div key={i} className="h-64 rounded-3xl bg-white/[0.02] border border-border/40 animate-pulse" />
              ))
            ) : projects.slice(0, 3).map((project) => (
              <ProjectPresenceCard key={project.id} project={project} />
            ))}
          </div>
        </section>

        {/* Intake Wizard Modal */}
        <AnimatePresence>
          {showIntake && <IntakeWizard onClose={() => setShowIntake(false)} />}
        </AnimatePresence>
      </div>
    </div>
  );
}



function IntakeWizard({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({ name: "", problem: "", frameworks: "", cloud: "AWS" });

  const mutation = useMutation({
    mutationFn: async (data: any) => {
      const fd = new FormData();
      fd.append("name", data.name);
      fd.append("requirements_text", data.problem);
      fd.append("frameworks", data.frameworks);
      const project = await createProject(fd);
      const run = await startWorkflow(project.id);
      return { project, run };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      router.push(`/projects/${data.project.id}?run=${data.run.id}`);
      onClose();
    }
  });

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-md p-6"
    >
      <motion.div 
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        className="w-full max-w-2xl bg-white dark:bg-[#0B0C10] border border-border/40 rounded-[2.5rem] shadow-2xl overflow-hidden"
      >
        <div className="p-12 space-y-10">
          <header className="flex items-center justify-between">
            <div className="space-y-1">
              <Badge tone="primary">Step {step} of 2</Badge>
              <h2 className="text-3xl font-black tracking-tight uppercase italic">{step === 1 ? "Strategic Intent" : "Technical Context"}</h2>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-secondary/10 rounded-full transition-colors">
              <PlusCircle className="h-6 w-6 rotate-45 text-secondary" />
            </button>
          </header>

          <div className="space-y-8">
            {step === 1 ? (
              <>
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Initiative Name</label>
                  <Input 
                    placeholder="e.g., Global Payments 2024"
                    value={formData.name}
                    onChange={e => setFormData({...formData, name: e.target.value})}
                    className="h-14 text-lg bg-secondary/5 border-transparent focus:bg-transparent"
                  />
                </div>
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Business Problem</label>
                  <textarea 
                    placeholder="What are we solving for?"
                    value={formData.problem}
                    onChange={e => setFormData({...formData, problem: e.target.value})}
                    className="w-full min-h-[160px] p-5 rounded-2xl bg-secondary/5 border-transparent focus:border-primary/20 focus:bg-transparent outline-none transition-all text-lg resize-none"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Regulatory Frameworks</label>
                  <Input 
                    placeholder="e.g., SOC2, HIPAA, PCI-DSS"
                    value={formData.frameworks}
                    onChange={e => setFormData({...formData, frameworks: e.target.value})}
                    className="h-14 text-lg bg-secondary/5 border-transparent focus:bg-transparent"
                  />
                </div>
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Preferred Cloud</label>
                  <div className="grid grid-cols-3 gap-4">
                    {['AWS', 'Azure', 'GCP'].map(c => (
                      <button
                        key={c}
                        onClick={() => setFormData({...formData, cloud: c})}
                        className={cn(
                          "py-4 rounded-xl border font-bold transition-all",
                          formData.cloud === c ? "bg-primary text-white border-primary shadow-lg shadow-primary/20" : "bg-secondary/5 border-transparent hover:border-border"
                        )}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <footer className="pt-6 flex items-center gap-4">
            {step === 2 && (
              <Button variant="outline" size="xl" className="flex-1 rounded-2xl" onClick={() => setStep(1)}>
                Back
              </Button>
            )}
            <Button 
              size="xl" 
              className="flex-[2] rounded-2xl gap-3" 
              onClick={() => {
                if (step === 1) setStep(2);
                else mutation.mutate(formData);
              }}
              disabled={mutation.isPending}
            >
              {mutation.isPending ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Orchestrating...
                </>
              ) : (
                <>
                  {step === 1 ? "Next Step" : "Initialize Solution"}
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </Button>
          </footer>
        </div>
      </motion.div>
    </motion.div>
  );
}
