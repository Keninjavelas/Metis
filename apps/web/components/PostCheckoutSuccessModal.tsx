"use client";

import React, { useState, useEffect } from "react";
import { Sparkles, CheckCircle2, X, ArrowRight, Trophy } from "lucide-react";
import { Button, Badge } from "@/components/ui";

export function PostCheckoutSuccessModal() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get("checkout") === "success" || urlParams.get("payment") === "success") {
        setIsOpen(true);
        // Clean URL query param
        const newUrl = window.location.pathname;
        window.history.replaceState({}, document.title, newUrl);
      }
    }
  }, []);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-card border border-green-500/30 rounded-2xl w-full max-w-md shadow-2xl p-6 relative space-y-6 text-center">
        <button
          onClick={() => setIsOpen(false)}
          className="absolute top-4 right-4 text-secondary hover:text-foreground p-1 rounded-lg hover:bg-secondary/10 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-green-500/10 text-green-500 border border-green-500/20 shadow-lg">
          <Trophy className="h-8 w-8 animate-bounce" />
        </div>

        <div className="space-y-2">
          <Badge tone="olive" className="normal-case">
            PAYMENT SUCCESSFUL
          </Badge>
          <h3 className="text-2xl font-black uppercase italic text-foreground">🎉 Welcome to Pro!</h3>
          <p className="text-xs text-secondary leading-relaxed">
            Your subscription has been activated. You now have full access to unlimited Monte Carlo simulations, daily Guardian drift scans, and team collaboration.
          </p>
        </div>

        <div className="p-4 rounded-xl border border-green-500/20 bg-green-500/5 text-left text-xs space-y-2">
          <p className="font-bold text-foreground flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-green-500" /> What to try next:
          </p>
          <ul className="space-y-1 text-secondary">
            <li>• Run a 10,000-iteration Monte Carlo cost simulation</li>
            <li>• Configure Guardian schedule in Settings</li>
            <li>• Invite teammates to your workspace</li>
          </ul>
        </div>

        <Button onClick={() => setIsOpen(false)} className="w-full font-bold py-3">
          Explore Pro Features
        </Button>
      </div>
    </div>
  );
}
