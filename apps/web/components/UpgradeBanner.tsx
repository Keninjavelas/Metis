"use client";

import React, { useState } from "react";
import { Sparkles, ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui";

export function FreeTierUpgradeBanner() {
  const [isVisible, setIsVisible] = useState(true);

  if (!isVisible) return null;

  return (
    <div className="relative bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white px-4 py-2.5 shadow-md flex items-center justify-between text-xs font-medium">
      <div className="flex items-center gap-2 max-w-4xl mx-auto text-center sm:text-left">
        <Sparkles className="h-4 w-4 text-amber-300 shrink-0 hidden sm:block animate-pulse" />
        <span>
          <strong className="font-bold">Unlock Full Power:</strong> Upgrade to Metis Pro for <span className="underline decoration-amber-300 font-bold">$7/mo</span> for unlimited Monte Carlo simulations, daily Guardian drift scans, and 5 team seats.
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <Link href="/pricing">
          <button className="bg-white text-blue-700 hover:bg-slate-100 px-3 py-1 rounded-full text-xs font-bold transition-all shadow-sm flex items-center gap-1">
            <span>Upgrade for $7</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </Link>
        <button
          onClick={() => setIsVisible(false)}
          className="text-white/70 hover:text-white p-1 rounded-md"
          title="Dismiss Banner"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
