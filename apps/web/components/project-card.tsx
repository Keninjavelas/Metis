import { ProjectRead } from "@/lib/types";
import { Badge, Button } from "./ui";
import { FolderRoot, GitBranch, ArrowRight, Clock, ShieldCheck, Activity, Settings } from "lucide-react";
import { motion } from "framer-motion";
import Link from "next/link";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

export function ProjectCard({
  project,
}: {
  project: ProjectRead;
  onSelect?: () => void;
}) {
  const latestRun = project.workflow_runs?.[0];
  const archScore = latestRun?.health_score ?? null;
  const securityScore = latestRun?.security_score ?? null;
  const runStatus = latestRun?.status || "not run";
  const frameworkLabel =
    project.frameworks?.length > 0
      ? project.frameworks.slice(0, 2).join(", ") +
        (project.frameworks.length > 2 ? ` +${project.frameworks.length - 2}` : "")
      : "No frameworks";

  return (
    <motion.div
      whileHover={{ y: -8, borderColor: "var(--primary)" }}
      className="panel p-8 flex flex-col gap-8 group bg-white/[0.02]"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex gap-5">
          <div className="p-3.5 rounded-2xl bg-primary/10 border border-primary/20 group-hover:scale-110 transition-transform">
            <FolderRoot className="h-6 w-6 text-primary" />
          </div>
          <div className="space-y-1">
            <h3 className="text-2xl font-black text-foreground tracking-tight group-hover:text-primary transition-colors">{project.name}</h3>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-secondary/50 font-bold uppercase tracking-widest">
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 opacity-60" />
                {format(new Date(project.created_at), "MMM d, yyyy")}
              </span>
              <span className="h-1 w-1 rounded-full bg-border/40" />
              <span className="flex items-center gap-1.5">
                <GitBranch className="h-3.5 w-3.5 opacity-60" />
                {project.workflow_runs?.length || 0} Reviews
              </span>
              <span className="h-1 w-1 rounded-full bg-border/40" />
              <Badge tone={runStatus === "completed" ? "olive" : "default"}>
                {runStatus}
              </Badge>
            </div>
          </div>
        </div>
      </div>

      <p className="text-secondary/80 leading-relaxed line-clamp-2 text-base font-medium">
        {project.description || project.source_text}
      </p>

      {/* Real Latest-Run Health & Compliance Metadata */}
      <div className="grid grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-secondary/5 border border-border/40 space-y-2">
          <div className="flex items-center gap-2 text-primary">
            <Activity className="h-3.5 w-3.5" />
            <span className="text-[10px] font-black uppercase tracking-widest">Arch Health</span>
          </div>
          <div className="flex items-end gap-1">
            <span className="text-2xl font-black text-foreground tabular-nums">
              {archScore != null ? archScore : "—"}
            </span>
            {archScore != null && (
              <span className="text-xs text-secondary/40 font-bold mb-1">/100</span>
            )}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-secondary/5 border border-border/40 space-y-2">
          <div className="flex items-center gap-2 text-green-500">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="text-[10px] font-black uppercase tracking-widest">
              {securityScore != null ? "Security Score" : "Frameworks"}
            </span>
          </div>
          <div className="flex items-end gap-1">
            <span className={cn("font-black text-foreground tabular-nums", securityScore != null ? "text-2xl" : "text-sm")}>
              {securityScore != null ? `${securityScore}/100` : frameworkLabel}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-auto pt-6 flex items-center gap-4">
        <Button variant="primary" className="flex-1 py-6 text-base font-bold shadow-lg shadow-primary/10" asChild>
          <Link href={`/projects/${project.id}`}>
            Open Workspace <ArrowRight className="ml-2 h-5 w-5" />
          </Link>
        </Button>
        <Button variant="secondary" className="p-4 rounded-xl" iconOnly>
          <Settings className="h-5 w-5 opacity-60" />
        </Button>
      </div>
    </motion.div>
  );
}

