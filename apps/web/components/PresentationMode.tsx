"use client";

import { useMemo, useState } from "react";
import { DollarSign, Pause, Play, X, Zap } from "lucide-react";

import { ArchitectureCanvas } from "@/components/ArchitectureCanvas";
import { Badge } from "@/components/ui";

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

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-slate-950 text-white">
      <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-8 py-4 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <Badge tone="primary" className="px-3 py-1 text-xs font-black tracking-widest normal-case">
            PRESENTATION MODE
          </Badge>
          <h2 className="text-xl font-black uppercase italic tracking-tight">{projectName}</h2>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-bold">
            <Zap className="h-4 w-4 text-blue-400" />
            <span>
              Score: <strong className="text-blue-400">{metisScore}/100</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-bold">
            <DollarSign className="h-4 w-4 text-green-400" />
            <span>
              Cost: <strong className="text-green-400">${costMonthly.toFixed(0)}/mo</strong>
            </span>
          </div>
          <button
            onClick={onClose}
            className="ml-4 rounded-xl bg-slate-800 p-2 text-slate-300 transition-all hover:bg-slate-700 hover:text-white"
            title="Exit Presentation Mode"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      <main className="flex-1 p-6">
        <div className="h-full overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/50 shadow-2xl">
          <ArchitectureCanvas architectureData={architectureData} readOnly />
        </div>
      </main>

      <footer className="flex items-center justify-between gap-6 border-t border-slate-800 bg-slate-900/90 px-8 py-4 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsPlaying((value) => !value)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg transition-all hover:bg-blue-500"
          >
            {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {isPlaying ? "Replaying presentation highlights..." : "Replay paused"}
          </span>
        </div>

        <div className="max-w-3xl flex-1 truncate rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 font-mono text-xs text-slate-300">
          {presentationLogs[activeStep % presentationLogs.length]}
        </div>

        <button
          onClick={() => setActiveStep((value) => value + 1)}
          className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 transition-all hover:bg-slate-700"
        >
          Next Stage →
        </button>
      </footer>
    </div>
  );
}
