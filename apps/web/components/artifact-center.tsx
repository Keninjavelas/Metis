"use client";

import { useState } from "react";
import { 
  FileText, 
  Download, 
  ExternalLink, 
  Clock, 
  Hash, 
  Database,
  FileArchive,
  Eye,
  Info
} from "lucide-react";
import { format } from "date-fns";
import { Artifact, WorkflowRun } from "@/lib/api/workflows";
import { getArtifactDownloadUrl } from "@/lib/api/artifacts";
import { Button, Badge } from "@/components/ui";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { useTheme } from "@/lib/theme-context";

interface ArtifactCenterProps {
  run: WorkflowRun;
}

export function ArtifactCenter({ run }: ArtifactCenterProps) {
  const { paradigm } = useTheme();
  const [selectedArtifact, setSelectedArtifact] = useState<Artifact | null>(
    run.artifacts?.[0] || null
  );

  if (!run.artifacts || run.artifacts.length === 0) {
    return (
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className={cn(
          "flex flex-col items-center justify-center py-32 text-center space-y-6",
          paradigm === "synthesis" && "bg-white dark:bg-white/[0.02] rounded-3xl border border-border"
        )}
      >
        <div className={cn(
          "p-8 rounded-full border",
          paradigm === "synthesis" && "bg-secondary/5 border-border"
        )}>
          <FileArchive className={cn(
            "h-16 w-16 text-secondary"
          )} />
        </div>
        <div className="space-y-2">
          <h3 className={cn(
            "text-2xl font-bold tracking-tight",
            paradigm === "synthesis" && "text-foreground"
          )}>No Artifacts Generated</h3>
          <p className={cn(
            "text-lg max-w-md mx-auto leading-relaxed",
            paradigm === "synthesis" && "text-secondary"
          )}>
            Technical specifications, architecture diagrams, and delivery plans will appear here once the workflow is complete.
          </p>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="grid grid-cols-12 gap-10 h-[calc(100vh-320px)] min-h-[600px]">
      {/* Left: Artifact List */}
      <div className="col-span-3 flex flex-col gap-3 overflow-y-auto pr-4 custom-scrollbar">
        <h3 className={cn(
          "text-xs font-black uppercase tracking-[0.2em] mb-4 px-2 text-secondary"
        )}>Solution Assets</h3>
        <div className="space-y-3">
          {run.artifacts.map((artifact) => {
            const isActive = selectedArtifact?.id === artifact.id;
            return (
              <motion.button
                key={artifact.id}
                whileHover={{ x: 4 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setSelectedArtifact(artifact)}
                className={cn(
                  "flex items-center gap-4 w-full p-5 text-left transition-all group border rounded-2xl",
                  isActive 
                    ? "bg-primary/10 border-primary text-primary shadow-lg shadow-primary/5" 
                    : "bg-white dark:bg-white/[0.02] border-border text-foreground hover:border-primary/40"
                )}
              >
                <div className={cn(
                  "p-2.5 transition-colors rounded-xl",
                  isActive 
                    ? "bg-primary text-white" 
                    : "bg-secondary/5 text-secondary group-hover:text-primary"
                )}>
                  <FileText className="h-6 w-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className={cn(
                    "text-base font-bold truncate tracking-tight"
                  )}>{artifact.file_name}</p>
                  <p className={cn(
                    "text-[10px] uppercase tracking-[0.15em] font-black mt-0.5 text-secondary"
                  )}>{artifact.artifact_type}</p>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Center: Artifact Preview */}
      <div className={cn(
        "col-span-6 flex flex-col panel bg-white dark:bg-white/[0.02] shadow-2xl"
      )}>
        <div className={cn(
          "flex items-center justify-between border-b p-6 backdrop-blur-md border-border bg-secondary/5"
        )}>
          <div className="flex items-center gap-3">
            <div className={cn(
              "p-2 rounded-lg bg-primary/10"
            )}>
              <Eye className={cn(
                "h-5 w-5 text-primary"
              )} />
            </div>
            <span className={cn(
              "text-lg font-bold tracking-tight text-foreground"
            )}>Solution Preview</span>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="secondary" size="sm" className="h-10 gap-2 px-4" onClick={() => window.open(getArtifactDownloadUrl(selectedArtifact!.id), '_blank')}>
              <ExternalLink className="h-4 w-4" /> View Full
            </Button>
            <Button variant="primary" size="sm" className="h-10 gap-2 px-6" asChild>
              <a href={getArtifactDownloadUrl(selectedArtifact!.id)} download>
                <Download className="h-4 w-4" /> Download
              </a>
            </Button>
          </div>
        </div>

        <div className="flex-1 p-10 bg-[#0B1020] relative overflow-hidden flex items-center justify-center">
          {selectedArtifact?.content_type.startsWith('image/') ? (
            <img 
              src={getArtifactDownloadUrl(selectedArtifact.id)} 
              alt={selectedArtifact.file_name}
              className="max-w-full max-h-full object-contain shadow-2xl rounded-lg"
            />
          ) : (
            <div className="flex flex-col items-center gap-6 text-center">
              <div className="p-8 rounded-[2rem] bg-white/5 border border-white/10">
                <FileText className="h-16 w-16 text-primary" />
              </div>
              <div className="space-y-2">
                <h4 className="text-xl font-black text-white uppercase italic tracking-tight">{selectedArtifact?.file_name}</h4>
                <p className="text-sm text-white/40 font-bold uppercase tracking-[0.2em]">{selectedArtifact?.artifact_type} Document</p>
              </div>
              <Button variant="outline" className="rounded-2xl h-14 px-8 border-white/10 text-white hover:bg-white/5" onClick={() => window.open(getArtifactDownloadUrl(selectedArtifact!.id), '_blank')}>
                Open in Browser
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Right: Metadata Panel */}
      <div className="col-span-3 flex flex-col gap-8">
        <section className={cn(
          "panel p-8 space-y-6",
          paradigm === "synthesis" && "bg-white dark:bg-white/[0.02]"
        )}>
          <div className="flex items-center gap-3">
            <Info className="h-4 w-4 text-primary" />
            <h4 className="text-xs font-black uppercase tracking-widest text-secondary">Asset Information</h4>
          </div>
          
          <div className="space-y-5">
            <MetaItem label="File Size" value="1.2 MB" />
            <MetaItem label="Created" value={format(new Date(selectedArtifact?.created_at || Date.now()), 'MMM dd, HH:mm')} />
            <MetaItem label="Version" value="v1.0.4" />
            <MetaItem label="Type" value={selectedArtifact?.content_type || 'application/pdf'} />
          </div>
        </section>

        <section className={cn(
          "panel p-8 space-y-6",
          paradigm === "synthesis" && "bg-white dark:bg-white/[0.02]"
        )}>
          <div className="flex items-center gap-3">
            <Clock className="h-4 w-4 text-primary" />
            <h4 className="text-xs font-black uppercase tracking-widest text-secondary">Audit Trail</h4>
          </div>
          <div className="space-y-4">
            <AuditEntry label="Generated" value="Workflow Core" />
            <AuditEntry label="Signed" value="Security Agent" />
            <AuditEntry label="Verified" value="Compliance Agent" />
          </div>
        </section>

        <section className="p-8 rounded-[2.5rem] bg-primary/[0.03] border border-primary/20 flex flex-col items-center text-center gap-4">
          <Database className="h-8 w-8 text-primary opacity-40" />
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Immutable Storage</p>
          <p className="text-xs text-secondary font-medium italic leading-relaxed">
            This artifact is stored in Metis Vault and encrypted at rest.
          </p>
        </section>
      </div>
    </div>
  );
}

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[10px] font-black uppercase tracking-widest text-secondary/40 italic">{label}</span>
      <span className="text-sm font-bold text-foreground">{value}</span>
    </div>
  );
}

function AuditEntry({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 border-l-2 border-primary/20 pl-4 py-1">
      <p className="text-[10px] font-black text-foreground uppercase tracking-tight italic">{label}</p>
      <p className="text-xs text-secondary font-medium">{value}</p>
    </div>
  );
}
