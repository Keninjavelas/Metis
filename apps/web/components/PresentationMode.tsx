"use client";

import { useEffect, useMemo, useState } from "react";
import { DollarSign, Pause, Play, X, Zap } from "lucide-react";

import { ArchitectureCanvas } from "@/components/ArchitectureCanvas";

export interface PresentationModeProps {
  isOpen: boolean;
  onClose: () => void;
  projectName?: string;
  metisScore?: number;
  costMonthly?: number;
}

export function PresentationMode({
  isOpen,
  onClose,
  projectName = "FinTech E-Commerce Infrastructure",
  metisScore = 94,
  costMonthly = 47.5,
}: PresentationModeProps) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [activeStep, setActiveStep] = useState(0);

  const architectureData = useMemo(
    () => ({
      nodes: [
        { id: "gateway", label: "API Gateway", type: "Gateway", description: "Secure ingress for payment traffic", isApi: true },
        { id: "payments", label: "Payment Service", type: "Service", description: "Authorization and orchestration", isApi: true },
        { id: "fraud", label: "Fraud Service", type: "Security", description: "Real-time risk scoring", isSecurity: true },
        { id: "ledger", label: "Aurora Ledger", type: "Database", description: "Transactional ledger store", isDatabase: true },
      ],
      edges: [
        { source: "gateway", target: "payments", label: "HTTPS" },
        { source: "payments", target: "fraud", label: "risk check" },
        { source: "payments", target: "ledger", label: "writes" },
      ],
    }),
    []
  );

  const presentationLogs = [
    "Architect Lead: proposed an event-driven payments core for resilience and demo speed.",
    "Security Lead: approved PCI isolation boundaries and zero-trust ingress controls.",
    "FinOps Lead: projected a lightweight starting cost with room to scale under load.",
    "Delivery Lead: converted the design into implementation-ready milestones for judges.",
  ];

  useEffect(() => {
    if (!isOpen || !isPlaying) return;
    const timer = window.setInterval(() => setActiveStep((value) => value + 1), 4_500);
    return () => window.clearInterval(timer);
  }, [isOpen, isPlaying]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0b0a09] text-[#ece5da]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#0b0a09]/90 px-6 py-4 backdrop-blur-md lg:px-8">
        <div className="flex items-center gap-4">
          <span className="rounded-full border border-[#ff5e46]/40 bg-[#ff5e46]/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#ff8a76]">
            Presentation mode
          </span>
          <h2 className="font-display text-2xl leading-none tracking-[-0.02em]">{projectName}</h2>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-full border border-white/10 px-3.5 py-1.5 text-xs text-[#9b9284]">
            <Zap className="h-3.5 w-3.5 text-[#ff8a76]" />
            <span>
              Score <strong className="text-[#ff8a76]">{metisScore}/100</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-white/10 px-3.5 py-1.5 text-xs text-[#9b9284]">
            <DollarSign className="h-3.5 w-3.5 text-[#8fb8a6]" />
            <span>
              Cost <strong className="text-[#8fb8a6]">${costMonthly.toFixed(0)}/mo</strong>
            </span>
          </div>
          <button
            onClick={onClose}
            className="ml-1 rounded-full border border-white/10 p-2.5 text-[#9b9284] transition-colors hover:border-white/25 hover:text-white"
            title="Exit Presentation Mode"
            aria-label="Exit presentation mode"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      <main className="flex-1 p-4 lg:p-6">
        <div className="h-full overflow-hidden rounded-2xl border border-white/10 bg-[#12100e]">
          <ArchitectureCanvas architectureData={architectureData} readOnly />
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 bg-[#0b0a09]/90 px-6 py-4 backdrop-blur-md lg:px-8">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsPlaying((value) => !value)}
            aria-label={isPlaying ? "Pause presentation" : "Play presentation"}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#ff5e46] text-[#12100e] transition-transform hover:scale-105"
          >
            {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
          </button>
          <span className="text-xs text-[#9b9284]">
            {isPlaying ? "Replaying presentation highlights" : "Replay paused"}
          </span>
        </div>

        <div className="max-w-3xl flex-1 truncate rounded-full border border-white/10 px-4 py-2.5 text-xs leading-relaxed text-[#9b9284]">
          {presentationLogs[activeStep % presentationLogs.length]}
        </div>

        <button
          onClick={() => setActiveStep((value) => value + 1)}
          className="rounded-full border border-white/10 px-4 py-2.5 text-xs font-semibold text-[#ece5da] transition-colors hover:border-[#ff5e46] hover:text-[#ff8a76]"
        >
          Next stage →
        </button>
      </footer>
    </div>
  );
}
