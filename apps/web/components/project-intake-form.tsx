"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { startTransition, useState } from "react";

import { createProject } from "@/lib/api";
import { fetchClient } from "@/lib/api/client";

import { Badge, Button, Input, Textarea } from "./ui";
import { useTheme } from "@/lib/theme-context";
import { cn } from "@/lib/utils";
import { Sparkles, FileCode, ArrowRight, Building2, ShieldCheck, Globe2 } from "lucide-react";

export interface EnterpriseEngagementPreset {
  id: string;
  label: string;
  badge: string;
  projectName: string;
  description: string;
  targetCloud: "AWS" | "GCP" | "Azure";
  frameworks: string;
  brief: string;
}

export const ENTERPRISE_ENGAGEMENT_PRESETS: EnterpriseEngagementPreset[] = [
  {
    id: "fintech-ledger-aws",
    label: "Regulated FinTech Ledger (AWS)",
    badge: "AWS · PCI-DSS v4.0 · PSD2",
    projectName: "Regulated FinTech Ledger",
    description:
      "Multi-tenant payment ledger on AWS with active-active PostgreSQL, KMS envelope encryption, and zero-trust VPC isolation.",
    targetCloud: "AWS",
    frameworks: "PCI-DSS v4.0, PSD2",
    brief:
      "Build a regulated multi-tenant payment ledger on AWS with PCI-DSS v4.0 and PSD2 compliance, active-active multi-AZ PostgreSQL, Redis caching, KMS envelope encryption, real-time fraud monitoring, and zero-trust VPC isolation.",
  },
  {
    id: "hipaa-clinical-gcp",
    label: "HIPAA Clinical Data Platform (GCP)",
    badge: "GCP · HIPAA · SOC2 Type II",
    projectName: "HIPAA Clinical Data Platform",
    description:
      "High-availability healthcare analytics backend on GCP with CMEK, VPC Service Controls, and immutable audit logging.",
    targetCloud: "GCP",
    frameworks: "HIPAA, SOC2 Type II",
    brief:
      "Design a high-availability healthcare analytics backend on GCP with HIPAA and SOC2 Type II controls, customer-managed encryption keys (CMEK), private VPC Service Controls, de-identified clinical data ingestion, and immutable audit logging.",
  },
  {
    id: "global-saas-azure",
    label: "Global Multi-Tenant SaaS Scale-Up (Azure)",
    badge: "Azure · 99.99% SLA · GDPR",
    projectName: "Global Multi-Tenant SaaS Scale-Up",
    description:
      "Enterprise B2B platform on Azure targeting 99.99% SLA with AKS clusters, FinOps guardrails, and regional failover.",
    targetCloud: "Azure",
    frameworks: "SOC2 Type II, GDPR",
    brief:
      "Architect an enterprise multi-tenant B2B SaaS platform on Azure targeting 99.99% SLA with SOC2 Type II and GDPR compliance, AKS Kubernetes clusters, automated FinOps budget guardrails, tenant data residency controls, and automated regional failover.",
  },
];

const defaultRequirements = ENTERPRISE_ENGAGEMENT_PRESETS[0].brief;

export function ProjectIntakeForm() {
  const { paradigm } = useTheme();
  const queryClient = useQueryClient();
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(ENTERPRISE_ENGAGEMENT_PRESETS[0].id);
  const [name, setName] = useState(ENTERPRISE_ENGAGEMENT_PRESETS[0].projectName);
  const [description, setDescription] = useState(ENTERPRISE_ENGAGEMENT_PRESETS[0].description);
  const [targetCloud, setTargetCloud] = useState<"AWS" | "GCP" | "Azure">(ENTERPRISE_ENGAGEMENT_PRESETS[0].targetCloud);
  const [requirements, setRequirements] = useState(defaultRequirements);
  const [frameworks, setFrameworks] = useState(ENTERPRISE_ENGAGEMENT_PRESETS[0].frameworks);
  const [file, setFile] = useState<File | null>(null);
  const [refining, setRefining] = useState(false);
  const [refineNote, setRefineNote] = useState<string | null>(null);

  const applyPreset = (preset: EnterpriseEngagementPreset) => {
    setSelectedPresetId(preset.id);
    setName(preset.projectName);
    setDescription(preset.description);
    setTargetCloud(preset.targetCloud);
    setRequirements(preset.brief);
    setFrameworks(preset.frameworks);
    setRefineNote(null);
  };

  const handleRefineBrief = async () => {
    setRefining(true);
    setRefineNote(null);
    try {
      const res = await fetchClient("/projects/refine-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: requirements }),
      });
      if (res?.refined_summary) setRequirements(res.refined_summary);
      if (Array.isArray(res?.hard_constraints) && res.hard_constraints.length > 0) {
        setFrameworks(res.hard_constraints.join(", "));
      }
      setRefineNote(
        `Refined (${Math.round((res?.compression_ratio ?? 1) * 100)}% length · ${(res?.hard_constraints || []).length} extracted constraints)`,
      );
    } catch {
      setRefineNote("Could not refine brief — check API connection.");
    } finally {
      setRefining(false);
    }
  };

  const mutation = useMutation({
    mutationFn: createProject,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
      ]);
    },
  });

  const buildSubmittedRequirements = () => {
    const trimmed = requirements.trim();
    if (!trimmed) return "";
    const hasCloudMention = new RegExp(`\\b${targetCloud}\\b`, "i").test(trimmed);
    return hasCloudMention ? trimmed : `${trimmed}\nTarget Cloud Provider: ${targetCloud}.`;
  };

  return (
    <section className={cn(
      "panel p-10 transition-all duration-500",
      paradigm === "synthesis" && "bg-white/[0.02]"
    )}>
      <div className="flex items-start justify-between gap-8 mb-8">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className={cn(
              "p-2 rounded-lg bg-primary/10"
            )}>
              <Sparkles className="h-5 w-5 text-primary" />
            </div>
            <p className="eyebrow">New Engagement</p>
          </div>
          <h2 className="section-title">Create a brief and kick off the workflow.</h2>
        </div>
        <Badge tone="olive">Text, PDF, DOCX, MD</Badge>
      </div>

      <div className="mb-8 rounded-2xl border border-border/70 bg-surface-elevated/60 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">
            Quick-Start Firm Engagements
          </p>
          <span className="text-[11px] text-secondary">
            One-click enterprise briefs pre-configured with cloud target &amp; compliance controls
          </span>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {ENTERPRISE_ENGAGEMENT_PRESETS.map((preset, index) => {
            const isSelected = selectedPresetId === preset.id;
            const Icon = index === 0 ? Building2 : index === 1 ? ShieldCheck : Globe2;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={cn(
                  "flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-all",
                  isSelected
                    ? "border-primary bg-primary/[0.07] shadow-sm"
                    : "border-border bg-surface hover:border-primary/40 hover:bg-surface-elevated"
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="rounded-full border border-border bg-background px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.08em] text-secondary">
                    {preset.targetCloud}
                  </span>
                </div>
                <div>
                  <p className="text-xs font-semibold text-foreground">{preset.label}</p>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-secondary">
                    {preset.description}
                  </p>
                </div>
                <span className="mt-auto font-mono text-[10px] text-primary/90">
                  {preset.frameworks}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <form
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          startTransition(() => {
            mutation.mutate({
              name,
              description,
              requirementsText: buildSubmittedRequirements(),
              frameworks,
              file,
            });
          });
        }}
      >
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1 text-secondary">Project_Name</label>
            <Input
              value={name}
              onChange={(event) => {
                setSelectedPresetId(null);
                setName(event.target.value);
              }}
              placeholder="Project name"
            />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1 text-secondary">Target_Cloud</label>
            <div className="grid grid-cols-3 gap-2">
              {(["AWS", "GCP", "Azure"] as const).map((cloud) => (
                <button
                  key={cloud}
                  type="button"
                  onClick={() => {
                    setSelectedPresetId(null);
                    setTargetCloud(cloud);
                  }}
                  className={cn(
                    "h-10 rounded-xl border font-mono text-xs font-semibold transition-colors",
                    targetCloud === cloud
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-surface text-secondary hover:border-primary/40 hover:text-foreground"
                  )}
                >
                  {cloud}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1 text-secondary">Frameworks</label>
            <Input
              value={frameworks}
              onChange={(event) => {
                setSelectedPresetId(null);
                setFrameworks(event.target.value);
              }}
              placeholder="PCI-DSS v4.0, SOC2 Type II, HIPAA..."
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1 text-secondary">Executive_Summary</label>
          <Input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Brief summary of the solution..." />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <label className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary">Solution_Requirements</label>
            <button
              type="button"
              disabled={refining || !requirements.trim()}
              onClick={handleRefineBrief}
              className="text-[10px] font-bold uppercase tracking-[0.12em] text-primary hover:underline disabled:opacity-50"
            >
              {refining ? "Refining..." : "Refine Brief (Tier-0)"}
            </button>
          </div>
          {refineNote && <p className="px-1 text-xs text-accent">{refineNote}</p>}
          <Textarea 
            value={requirements} 
            onChange={(event) => {
              setSelectedPresetId(null);
              setRequirements(event.target.value);
            }} 
            placeholder="Describe functional and non-functional requirements in detail..."
            className="min-h-[160px] resize-none"
          />
        </div>

        <div className="flex items-center justify-between gap-6 pt-4">
          <div className="flex-1 flex items-center gap-4 p-4 rounded-2xl bg-secondary/5 border border-dashed border-border/40 group/upload cursor-pointer hover:bg-white hover:border-primary/40 transition-all">
            <div className="h-10 w-10 rounded-xl bg-white/5 flex items-center justify-center text-secondary/40 group-hover/upload:text-primary transition-colors">
              <FileCode className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <p className="text-[10px] font-black uppercase tracking-widest text-secondary/40 group-hover/upload:text-primary transition-colors">Attach Artifacts</p>
              <p className="text-[9px] font-bold text-secondary/30 uppercase">PDF, DOCX, PNG (Max 10MB)</p>
            </div>
            <input 
              type="file" 
              className="hidden" 
              onChange={(e) => setFile(e.target.files?.[0] || null)} 
            />
          </div>

          <Button 
            type="submit" 
            size="xl" 
            className="px-12 h-16 rounded-2xl font-black uppercase tracking-[0.2em] text-xs shadow-xl shadow-primary/20 gap-3"
            disabled={mutation.isPending}
          >
            {mutation.isPending ? (
              <>
                <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Processing...
              </>
            ) : (
              <>
                Initialize Workspace
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </div>
        
        {mutation.isSuccess && (
          <p className="text-sm text-center font-bold animate-pulse text-green-600">
            Project created. Open it to run the pipeline.
          </p>
        )}
        {mutation.isError && (
          <p className="text-sm text-red-500 text-center font-bold">
            {(mutation.error as Error).message || "Project creation failed."}
          </p>
        )}
      </form>
    </section>
  );
}
