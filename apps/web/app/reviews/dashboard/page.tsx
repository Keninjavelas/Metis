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
} from "lucide-react";
import Link from "next/link";
import { PageHeader, Reveal } from "@/components/editorial";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

const FILTERS = ["all", "submitted", "in_review", "approved", "rejected", "changes_requested"];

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
      case "approved": return "text-accent";
      case "rejected": return "text-primary";
      case "changes_requested": return "text-amber-600 dark:text-amber-400";
      case "in_review": return "text-secondary";
      case "archived": return "text-secondary/60";
      default: return "text-secondary";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "approved": return <CheckCircle2 className="h-3.5 w-3.5" />;
      case "rejected": return <AlertTriangle className="h-3.5 w-3.5" />;
      case "in_review": return <Clock className="h-3.5 w-3.5" />;
      case "archived": return <Archive className="h-3.5 w-3.5" />;
      default: return <ShieldCheck className="h-3.5 w-3.5" />;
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
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-7xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="01"
          kicker="Governance"
          title={
            <>
              Review <em className="text-primary">dashboard.</em>
            </>
          }
          description="Manage and review architecture proposals across your organization."
          meta="Review ledger"
          actions={
            <div className="relative">
              <Search className="absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary/50" />
              <input
                placeholder="Search reviews…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search reviews"
                className="h-9 w-56 border-b border-border bg-transparent pl-6 pr-2 text-xs text-foreground outline-none transition-colors placeholder:text-secondary/40 focus:border-primary"
              />
            </div>
          }
        />

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter reviews by status">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn("tag capitalize transition-colors", filter === f ? "tag-accent" : "hover:text-foreground")}
            >
              {f.replace("_", " ")}
            </button>
          ))}
        </div>

        <div>
          {isLoading ? (
            <div className="h-24 animate-pulse border border-border bg-surface/40" />
          ) : isError ? (
            <div className="border-l-2 border-primary bg-primary/[0.06] p-4 text-sm text-primary">
              Reviews could not be loaded for this organization.
            </div>
          ) : filteredReviews.length === 0 ? (
            <div className="flex flex-col items-center justify-center border border-dashed border-border py-16 text-center">
              <span className="font-mono text-2xs uppercase tracking-[0.2em] text-secondary/50">00 / Empty ledger</span>
              <p className="mt-2 font-display text-xl text-foreground">
                {search || filter !== "all" ? "No reviews match this filter." : "No reviews found."}
              </p>
            </div>
          ) : (
            <div className="border-t border-border">
              {filteredReviews.map((review: any, index: number) => (
                <Reveal key={review.id} delay={Math.min(index * 0.03, 0.2)}>
                  <div className="group grid gap-4 border-b border-border py-5 transition-colors hover:bg-surface/40 sm:grid-cols-[auto_1fr_auto] sm:items-center">
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-2xs tracking-[0.16em] text-secondary/50">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className={cn("border border-border p-2", getStatusColor(review.status))}>
                        {getStatusIcon(review.status)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-xl leading-tight text-foreground">
                        {projectNames.get(review.project_id) ?? `Project ${review.project_id.substring(0, 8)}…`}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-secondary/60">
                        <span>{new Date(review.created_at).toLocaleDateString()}</span>
                        <span className="h-1 w-1 bg-secondary/40" aria-hidden />
                        <span>Run {review.workflow_run_id.substring(0, 8)}</span>
                        <span className="h-1 w-1 bg-secondary/40" aria-hidden />
                        <span className={getStatusColor(review.status)}>{review.status.replace("_", " ")}</span>
                      </div>
                    </div>
                    <Link href={`/projects/${review.project_id}/diff?to=${review.workflow_run_id}`}>
                      <Button variant="outline" className="gap-2">
                        View diff
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
