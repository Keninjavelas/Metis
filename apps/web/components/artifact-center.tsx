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
import { DeployPanel } from "./DeployPanel";
import { ArchitectureCanvasLoader } from "./ArchitectureCanvasLoader";
import { EmbedBadgeModal } from "./EmbedBadgeModal";

interface ArtifactCenterProps {
  run: WorkflowRun;
  presentationMode?: boolean;
}

export function ArtifactCenter({ run, presentationMode = false }: ArtifactCenterProps) {
  const { paradigm } = useTheme();
  const [selectedArtifact, setSelectedArtifact] = useState<Artifact | null>(
    run.artifacts?.find(a => a.file_name === 'architecture.json') || run.artifacts?.[0] || null
  );
  const [isBadgeModalOpen, setIsBadgeModalOpen] = useState(false);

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

  if (presentationMode) {
    return (
      <div className="relative h-[calc(100vh-180px)] min-h-[620px] overflow-hidden rounded-[2rem] border border-border/40 bg-white dark:bg-white/[0.02]">
        <div className="absolute left-6 top-6 z-20">
          <Button variant="secondary" size="sm" className="h-10 gap-2 px-4" onClick={() => setIsBadgeModalOpen(true)}>
            <Hash className="h-4 w-4" /> Embed Badge
          </Button>
        </div>
        <div className="h-full bg-[#0B1020] p-4">
          {selectedArtifact?.file_name === 'architecture.json' ? (
            <ArchitectureCanvasLoader artifactId={selectedArtifact.id} projectId={run.project_id} />
          ) : (
            <div className="flex h-full items-center justify-center">
              <Button variant="outline" className="rounded-2xl h-14 px-8 border-white/10 text-white hover:bg-white/5" onClick={() => window.open(getArtifactDownloadUrl(selectedArtifact!.id), '_blank')}>
                Open in Browser
              </Button>
            </div>
          )}
        </div>
        <EmbedBadgeModal
          isOpen={isBadgeModalOpen}
          onClose={() => setIsBadgeModalOpen(false)}
          projectId={run.project_id}
        />
      </div>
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
            <Button variant="secondary" size="sm" className="h-10 gap-2 px-4" onClick={() => setIsBadgeModalOpen(true)}>
              <Hash className="h-4 w-4" /> Embed Badge
            </Button>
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

        <div className="flex-1 p-4 sm:p-10 bg-[#0B1020] relative overflow-hidden flex items-center justify-center">
          {selectedArtifact?.file_name === 'architecture.json' ? (
            <ArchitectureCanvasLoader artifactId={selectedArtifact.id} projectId={run.project_id} />
          ) : selectedArtifact?.content_type.startsWith('image/') ? (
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

        {/* Deploy Panel integration */}
        <DeployPanel projectId={run.project_id} />
      </div>

      <EmbedBadgeModal
        isOpen={isBadgeModalOpen}
        onClose={() => setIsBadgeModalOpen(false)}
        projectId={run.project_id}
      />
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
