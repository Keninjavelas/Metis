"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sparkles, ArrowRight, X } from "lucide-react";
import Link from "next/link";

import { fetchClient } from "@/lib/api/client";

export function FreeTierUpgradeBanner() {
  const [isVisible, setIsVisible] = useState(true);
  const { data: usage } = useQuery<{ tier?: string }>({
    queryKey: ["org-usage"],
    queryFn: () => fetchClient("/organizations/me/usage/detailed"),
    staleTime: 5 * 60 * 1000,
  });

  if (!isVisible || usage?.tier !== "starter") return null;

  return (
    <div className="relative flex items-center justify-between gap-4 border-b border-primary/15 bg-primary/[0.04] px-4 py-2">
      <div className="mx-auto flex max-w-4xl items-center gap-2 text-center sm:text-left">
        <Sparkles className="hidden h-3.5 w-3.5 shrink-0 text-primary sm:block" />
        <span className="text-[11px] leading-snug text-secondary">
          <strong className="font-semibold text-foreground">Starter plan.</strong> Upgrade to Pro for 5 members, 100
          projects, 100 runs per project, and organization knowledge search.
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Link
          href="/pricing"
          className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1 text-[10px] font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
        >
          <span>View plans</span>
          <ArrowRight className="h-3 w-3" />
        </Link>
        <button
          onClick={() => setIsVisible(false)}
          className="rounded-lg p-1 text-secondary transition-colors hover:bg-background hover:text-foreground"
          title="Dismiss banner"
          aria-label="Dismiss upgrade banner"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
