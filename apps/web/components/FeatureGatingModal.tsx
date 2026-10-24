"use client";

import React from "react";
import { Sparkles, CheckCircle2, X, ArrowRight, ShieldCheck, Zap } from "lucide-react";
import { Button, Badge } from "@/components/ui";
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
  featureName = "Pro Feature",
  featureDescription = "This capability is available on the Metis Pro tier.",
}: FeatureGatingModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-card border border-border/80 rounded-2xl w-full max-w-md shadow-2xl p-6 relative space-y-6">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-secondary hover:text-foreground p-1 rounded-lg hover:bg-secondary/10 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="space-y-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Zap className="h-6 w-6" />
          </div>
          <Badge tone="primary" className="normal-case">
            PRO FEATURE UNLOCK
          </Badge>
          <h3 className="text-xl font-bold text-foreground">{featureName}</h3>
          <p className="text-xs text-secondary leading-relaxed">{featureDescription}</p>
        </div>

        <div className="p-4 rounded-xl border border-primary/20 bg-primary/[0.04] space-y-2 text-xs">
          <p className="font-bold text-foreground flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-primary" /> What's included in Pro (₹665/mo):
          </p>
          <ul className="space-y-1.5 text-secondary pt-1">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-green-500 shrink-0" />
              <span>Unlimited Monte Carlo 10k simulations</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-green-500 shrink-0" />
              <span>Daily Guardian cloud drift detection</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-green-500 shrink-0" />
              <span>5 Team Collaboration seats</span>
            </li>
          </ul>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button variant="outline" onClick={onClose}>
            Maybe Later
          </Button>
          <Link href="/pricing">
            <Button onClick={onClose} className="inline-flex items-center gap-2 font-bold">
              <span>Upgrade for ₹665/mo</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
