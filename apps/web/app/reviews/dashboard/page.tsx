"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listReviews } from "@/lib/api/reviews";
import { fetchProjects } from "@/lib/api";
import { 
  ShieldCheck, 
  Search, 
  CheckCircle2,
  AlertTriangle,
  Clock,
  Archive,
  ArrowUpRight,
  Filter
} from "lucide-react";
import { Button, Input, Badge } from "@/components/ui";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import Link from "next/link";

export default function ReviewDashboardPage() {
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const { data: reviews, isLoading, isError } = useQuery({
    queryKey: ["reviews"],
    queryFn: () => listReviews(),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: fetchProjects,
  });

  const projectNames = new Map(projects.map((project) => [project.id, project.name]));

  const getStatusColor = (status: string) => {
    switch (status) {
      case "approved": return "text-green-500 bg-green-500/10";
      case "rejected": return "text-red-500 bg-red-500/10";
      case "changes_requested": return "text-amber-500 bg-amber-500/10";
      case "in_review": return "text-blue-500 bg-blue-500/10";
      case "submitted": return "text-purple-500 bg-purple-500/10";
      case "archived": return "text-gray-500 bg-gray-500/10";
      default: return "text-secondary bg-secondary/10";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "approved": return <CheckCircle2 className="h-4 w-4" />;
      case "rejected": return <AlertTriangle className="h-4 w-4" />;
      case "in_review": return <Clock className="h-4 w-4 animate-pulse" />;
      case "archived": return <Archive className="h-4 w-4" />;
      default: return <ShieldCheck className="h-4 w-4" />;
    }
  };

  const filteredReviews = (reviews ?? []).filter((review: any) => {
    if (filter !== "all" && review.status !== filter) return false;
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      (projectNames.get(review.project_id) ?? "").toLowerCase().includes(term) ||
      review.project_id.toLowerCase().includes(term) ||
      review.workflow_run_id.toLowerCase().includes(term)
    );
  });

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar">
      <div className="max-w-7xl mx-auto py-8 px-8 space-y-8">
        <header className="flex items-end justify-between border-b border-border/40 pb-6">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h1 className="text-2xl font-black tracking-tight text-foreground uppercase italic">Governance Dashboard</h1>
            </div>
            <p className="text-secondary font-medium">
              Manage and review architecture proposals across your organization.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-secondary/40" />
              <Input
                placeholder="Search reviews..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-10 w-64 bg-secondary/5 border-transparent focus:bg-transparent rounded-xl"
              />
            </div>
          </div>
        </header>

        <div className="flex gap-4">
          {["all", "submitted", "in_review", "approved", "rejected", "changes_requested"].map(f => (
            <Button
              key={f}
              variant={filter === f ? "primary" : "outline"}
              onClick={() => setFilter(f)}
              className={cn("rounded-full uppercase tracking-widest text-[10px] font-black h-8 px-4", filter !== f && "border-border/40 hover:bg-primary/5")}
            >
              {f.replace("_", " ")}
            </Button>
          ))}
        </div>

        <div className="grid gap-4">
          {isLoading ? (
            <div className="h-32 border border-border/40 rounded-3xl animate-pulse bg-secondary/5" />
          ) : isError ? (
            <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-500">
              Reviews could not be loaded for this organization.
            </div>
          ) : filteredReviews.length === 0 ? (
            <div className="text-center py-12 text-secondary/40 font-bold uppercase tracking-widest text-xs">
              {search || filter !== "all" ? "No reviews match this filter." : "No reviews found."}
            </div>
          ) : (
            filteredReviews.map((review: any) => (
              <motion.div 
                key={review.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center justify-between p-5 rounded-3xl bg-white dark:bg-white/[0.02] border border-border/40 hover:border-primary/20 transition-all group"
              >
                <div className="flex items-center gap-6">
                  <div className={cn("h-12 w-12 rounded-2xl flex items-center justify-center transition-colors", getStatusColor(review.status))}>
                    {getStatusIcon(review.status)}
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-black text-foreground">
                      {projectNames.get(review.project_id) ?? `Project ${review.project_id.substring(0, 8)}…`}
                    </h3>
                    <div className="flex items-center gap-2 text-xs font-bold text-secondary/40 uppercase tracking-widest">
                      <span>{new Date(review.created_at).toLocaleDateString()}</span>
                      <span>•</span>
                      <span>Run: {review.workflow_run_id.substring(0, 8)}</span>
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-6">
                  <span className={cn("px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest", getStatusColor(review.status))}>
                    {review.status.replace("_", " ")}
                  </span>
                  
                  <Link href={`/projects/${review.project_id}/diff?to=${review.workflow_run_id}`}>
                    <Button variant="outline" className="h-10 px-4 rounded-xl border-border/40 gap-2 font-bold group-hover:border-primary/40 group-hover:text-primary transition-colors">
                      View Diff
                      <ArrowUpRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </motion.div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
