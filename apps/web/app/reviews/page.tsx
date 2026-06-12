"use client";

import { useState } from "react";
import { 
  ShieldCheck, 
  Upload, 
  FileText, 
  Search, 
  ArrowRight, 
  ClipboardCheck,
  PlusCircle,
  FileSearch,
  CheckCircle2,
  AlertTriangle,
  Zap,
  History
} from "lucide-react";
import { Button, Input, Badge } from "@/components/ui";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

export default function ArchitectureReviewPage() {
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const handleUpload = () => {
    setIsUploading(true);
    // Simulate upload and analysis
    setTimeout(() => setIsUploading(false), 3000);
  };

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar bg-background">
      <div className="max-w-[1600px] mx-auto py-12 px-12 space-y-16">
        <header className="flex items-center justify-between border-b border-border/40 pb-8">
          <div className="space-y-1">
            <h1 className="text-4xl font-black tracking-tight text-foreground uppercase italic">
              Architecture <span className="text-primary">Review</span> Mode
            </h1>
            <p className="text-sm text-secondary font-medium italic">Upload existing architecture diagrams, design docs, or ADRs for deep analysis.</p>
          </div>
          <div className="flex items-center gap-4">
             <Button variant="outline" className="rounded-2xl gap-3 font-bold px-8 h-14 border-border/40">
              <History className="h-5 w-5" />
              Review History
            </Button>
          </div>
        </header>

        <section className="grid grid-cols-12 gap-12">
          {/* Left: Upload Zone */}
          <div className="col-span-7 space-y-10">
            <div className={cn(
              "aspect-[16/9] rounded-[3rem] border-2 border-dashed flex flex-col items-center justify-center p-12 transition-all relative overflow-hidden group",
              isUploading ? "border-primary/40 bg-primary/5" : "border-border/40 hover:border-primary/40 hover:bg-secondary/5"
            )}>
              <AnimatePresence mode="wait">
                {isUploading ? (
                  <motion.div 
                    key="uploading"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="flex flex-col items-center gap-6 text-center"
                  >
                    <div className="h-20 w-20 rounded-full border-4 border-primary border-t-transparent animate-spin" />
                    <div className="space-y-2">
                      <h3 className="text-2xl font-black text-foreground italic uppercase">Analyzing System...</h3>
                      <p className="text-sm text-secondary font-medium">Metis is synthesizing your architecture and extracting strategic risks.</p>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div 
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex flex-col items-center gap-8 text-center"
                  >
                    <div className="h-24 w-24 rounded-[2rem] bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
                      <Upload className="h-10 w-10" />
                    </div>
                    <div className="space-y-3">
                      <h3 className="text-2xl font-black text-foreground italic uppercase">Drop Architecture Artifacts</h3>
                      <p className="text-base text-secondary font-medium max-w-sm">
                        Support for PDF, PNG, JPG, DOCX, and Mermaid diagrams.
                      </p>
                    </div>
                    <Button size="xl" className="rounded-2xl font-black uppercase tracking-widest text-xs px-10 h-16 shadow-xl shadow-primary/20" onClick={handleUpload}>
                      Initialize Review
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
              
              {/* Background patterns */}
              <div className="absolute inset-0 pointer-events-none opacity-5">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(37,99,235,0.4)_0%,transparent_70%)]" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8">
              <ReviewFeatureCard 
                icon={FileSearch} 
                title="Pattern Detection" 
                desc="Automatic identification of microservices, serverless, and monolith patterns."
              />
              <ReviewFeatureCard 
                icon={ShieldCheck} 
                title="Security Scanning" 
                desc="STRIDE-based threat assessment of your existing topology."
              />
            </div>
          </div>

          {/* Right: Requirements & Context */}
          <div className="col-span-5 space-y-10">
            <div className="panel p-10 space-y-8 bg-white dark:bg-white/[0.02]">
              <div className="space-y-2">
                <h4 className="text-xl font-black uppercase tracking-tight italic">Review <span className="text-primary">Scope</span></h4>
                <p className="text-sm text-secondary font-medium italic">Define what you want Metis to focus on during the review.</p>
              </div>
              
              <div className="space-y-6">
                <ScopeItem label="Security & Compliance" active />
                <ScopeItem label="Cost Optimization" />
                <ScopeItem label="Scalability & Performance" active />
                <ScopeItem label="Technical Debt Assessment" active />
              </div>

              <div className="pt-6 border-t border-border/40">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary/40 mb-4">Enterprise Compliance Frameworks</p>
                <div className="flex flex-wrap gap-2">
                  <Badge className="rounded-full px-3 py-1 text-[9px] font-bold border-border/40">SOC2 TYPE II</Badge>
                  <Badge className="rounded-full px-3 py-1 text-[9px] font-bold border-border/40">HIPAA</Badge>
                  <Badge className="rounded-full px-3 py-1 text-[9px] font-bold border-border/40">PCI DSS v4.0</Badge>
                  <Badge className="rounded-full px-3 py-1 text-[9px] font-bold border-border/40">GDPR</Badge>
                </div>
              </div>
            </div>

            <section className="p-10 rounded-[3rem] bg-primary/[0.03] border border-primary/20 space-y-6 relative overflow-hidden group">
              <div className="flex items-center gap-4 text-primary relative z-10">
                <Zap className="h-5 w-5" />
                <h4 className="text-xs font-black uppercase tracking-[0.2em]">Live Intelligence</h4>
              </div>
              <p className="text-sm text-secondary font-medium leading-relaxed relative z-10 italic">
                "For high-traffic payment systems, I typically look for single points of failure in the egress gateway and database replication lag."
              </p>
            </section>
          </div>
        </section>
      </div>
    </div>
  );
}

function ReviewFeatureCard({ icon: Icon, title, desc }: any) {
  return (
    <div className="p-8 rounded-[2.5rem] bg-white dark:bg-white/[0.02] border border-border/40 space-y-4 group hover:border-primary/40 transition-all">
      <div className="h-12 w-12 rounded-2xl bg-secondary/5 flex items-center justify-center text-secondary/40 group-hover:bg-primary/10 group-hover:text-primary transition-all">
        <Icon className="h-6 w-6" />
      </div>
      <div className="space-y-1">
        <h4 className="text-base font-black text-foreground uppercase tracking-tight italic">{title}</h4>
        <p className="text-xs text-secondary font-medium leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}

function ScopeItem({ label, active }: { label: string, active?: boolean }) {
  return (
    <div className="flex items-center justify-between p-5 rounded-2xl bg-secondary/5 border border-transparent hover:border-border/40 transition-all cursor-pointer group">
      <span className={cn(
        "text-sm font-bold transition-colors",
        active ? "text-foreground" : "text-secondary/60 group-hover:text-foreground"
      )}>{label}</span>
      <div className={cn(
        "h-5 w-5 rounded-md border-2 flex items-center justify-center transition-all",
        active ? "bg-primary border-primary text-white" : "border-border/40 text-transparent"
      )}>
        <CheckCircle2 className="h-3.5 w-3.5" />
      </div>
    </div>
  );
}
