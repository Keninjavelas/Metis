"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { startTransition, useState } from "react";

import { createProject } from "@/lib/api";

import { Badge, Button, Input, Textarea } from "./ui";
import { useTheme } from "@/lib/theme-context";
import { cn } from "@/lib/utils";
import { Sparkles, Terminal, FileCode, ArrowRight } from "lucide-react";

const defaultRequirements =
  "Build a PCI-compliant digital payments platform serving 5 million users on AWS with 99.95% uptime, real-time fraud monitoring, dispute handling, operational dashboards, and a partner API for merchants.";

export function ProjectIntakeForm() {
  const { paradigm } = useTheme();
  const queryClient = useQueryClient();
  const [name, setName] = useState("Digital Payments Platform");
  const [description, setDescription] = useState("Example enterprise solution brief for MVP validation.");
  const [requirements, setRequirements] = useState(defaultRequirements);
  const [frameworks, setFrameworks] = useState("PCI DSS,SOC2");
  const [file, setFile] = useState<File | null>(null);

  const mutation = useMutation({
    mutationFn: createProject,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
      ]);
    },
  });

  return (
    <section className={cn(
      "panel p-10 transition-all duration-500",
      paradigm === "synthesis" && "bg-white dark:bg-white/[0.02]"
    )}>
      <div className="flex items-start justify-between gap-8 mb-10">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className={cn(
              "p-2 rounded-lg bg-primary/10"
            )}>
              <Sparkles className="h-5 w-5 text-primary" />
            </div>
            <p className="eyebrow">New Project</p>
          </div>
          <h2 className="section-title">Create a brief and kick off the workflow.</h2>
        </div>
        <Badge tone="olive">Text, PDF, DOCX, MD</Badge>
      </div>

      <form
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          startTransition(() => {
            mutation.mutate({
              name,
              description,
              requirementsText: requirements,
              frameworks,
              file,
            });
          });
        }}
      >
        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1 text-secondary">Project_Name</label>
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Project name" />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1 text-secondary">Frameworks</label>
            <Input value={frameworks} onChange={(event) => setFrameworks(event.target.value)} placeholder="PCI DSS, SOC2, HIPAA..." />
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1 text-secondary">Executive_Summary</label>
          <Input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Brief summary of the solution..." />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <label className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary">Solution_Requirements</label>
            <span className="text-[9px] font-bold text-primary/40 italic uppercase">AI-Ready Analysis</span>
          </div>
          <Textarea 
            value={requirements} 
            onChange={(event) => setRequirements(event.target.value)} 
            placeholder="Describe functional and non-functional requirements in detail..."
            className="min-h-[160px] resize-none"
          />
        </div>

        <div className="flex items-center justify-between gap-6 pt-4">
          <div className="flex-1 flex items-center gap-4 p-4 rounded-2xl bg-secondary/5 border border-dashed border-border/40 group/upload cursor-pointer hover:bg-white hover:border-primary/40 transition-all">
            <div className="h-10 w-10 rounded-xl bg-white dark:bg-white/5 flex items-center justify-center text-secondary/40 group-hover/upload:text-primary transition-colors">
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
