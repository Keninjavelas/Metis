"use client";

import React from "react";
import { Sparkles, CheckCircle2, X, ArrowRight, Zap } from "lucide-react";
import { Button } from "@/components/ui";
import Link from "next/link";

export interface FeatureGatingModalProps {
  isOpen: boolean;
  onClose: () => void;
  featureName?: string;
  featureDescription?: string;
}

export function FeatureGatingModal({
  isOpen,
  onClose,
  featureName = "Pro feature",
  featureDescription = "This capability is available on the Metis Pro tier.",
}: FeatureGatingModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="relative w-full max-w-md space-y-6 border border-border bg-background p-6 shadow-plate">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1 text-secondary transition-colors hover:text-foreground"
          aria-label="Close upgrade dialog"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="space-y-3 border-b border-border pb-4">
          <div className="flex items-center justify-between">
            <div className="border border-border p-2.5 text-primary">
              <Zap className="h-5 w-5" />
            </div>
            <span className="tag tag-accent">Pro unlock</span>
          </div>
          <h3 className="font-display text-2xl text-foreground">{featureName}</h3>
          <p className="text-xs leading-relaxed text-secondary">{featureDescription}</p>
        </div>

        <div className="space-y-2 border-l-2 border-primary bg-primary/[0.05] p-4 text-xs">
          <p className="flex items-center gap-1.5 font-medium text-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" /> Included in Pro (₹665/mo)
          </p>
          <ul className="space-y-1.5 pt-1 text-secondary">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span>Unlimited Monte Carlo 10k simulations</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span>Daily Guardian cloud drift detection</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span>5 team collaboration seats</span>
            </li>
          </ul>
        </div>

        <div className="flex items-center justify-end gap-3 pt-1">
          <Button variant="outline" onClick={onClose}>
            Maybe later
          </Button>
          <Link href="/pricing">
            <Button onClick={onClose} className="gap-2">
              <span>Upgrade for ₹665/mo</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
