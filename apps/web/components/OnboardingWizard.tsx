"use client";

import React, { useState, useEffect } from "react";
import { Sparkles, ArrowRight, Check, X, FileCode2, LayoutTemplate, BookOpen, Compass } from "lucide-react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

const ONBOARDING_STORAGE_KEY = "metis_onboarding_completed_v1";

export interface OnboardingStep {
  title: string;
  description: string;
  icon: React.ElementType;
  position: "left" | "center" | "right";
  highlightSelector?: string;
}

const STEPS: OnboardingStep[] = [
  {
    title: "Artifact Center (Left Panel)",
    description: "Access all generated architectural documentation, Terraform code, threat models, and ADRs.",
    icon: FileCode2,
    position: "left",
  },
  {
    title: "Interactive Canvas (Center Panel)",
    description: "Explore the live system graph. Click any service node to view detailed cost metrics and security risk scores.",
    icon: LayoutTemplate,
    position: "center",
  },
  {
    title: "Metis Guide (Right Panel)",
    description: "Your AI Architecture Assistant. Ask clarifying questions, request pattern comparisons, or generate compliance reports.",
    icon: BookOpen,
    position: "right",
  },
];

export function OnboardingWizard() {
  const [isOpen, setIsOpen] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const isCompleted = localStorage.getItem(ONBOARDING_STORAGE_KEY);
      if (!isCompleted) {
        setIsOpen(true);
      }
    }
  }, []);

  const handleNext = () => {
    if (currentStepIndex < STEPS.length - 1) {
      setCurrentStepIndex((prev) => prev + 1);
    } else {
      completeWizard();
    }
  };

  const completeWizard = () => {
    if (typeof window !== "undefined") {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, "true");
    }
    setIsOpen(false);
  };

  if (!isOpen) return null;

  const currentStep = STEPS[currentStepIndex];
  const StepIcon = currentStep.icon;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      {/* Dynamic position container */}
      <div
        className={cn(
          "w-full max-w-lg bg-card border border-border/80 rounded-2xl shadow-2xl p-6 relative space-y-6 transition-all duration-500",
          currentStep.position === "left" && "sm:mr-[400px]",
          currentStep.position === "right" && "sm:ml-[400px]"
        )}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-border/40 pb-4">
          <div className="flex items-center gap-2 text-xs font-bold text-primary uppercase tracking-wider">
            <Compass className="h-4 w-4" />
            <span>Workspace Tour ({currentStepIndex + 1}/{STEPS.length})</span>
          </div>

          <button
            onClick={completeWizard}
            className="text-secondary hover:text-foreground p-1 rounded-lg hover:bg-secondary/10 transition-colors"
            title="Skip Tour"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step Content */}
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary shrink-0">
            <StepIcon className="h-6 w-6" />
          </div>

          <div className="space-y-1.5 flex-1">
            <h3 className="text-lg font-bold text-foreground">{currentStep.title}</h3>
            <p className="text-xs text-secondary leading-relaxed">{currentStep.description}</p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="flex items-center gap-1.5">
          {STEPS.map((_, idx) => (
            <div
              key={idx}
              className={cn(
                "h-1.5 flex-1 rounded-full transition-all duration-300",
                idx === currentStepIndex ? "bg-primary" : idx < currentStepIndex ? "bg-primary/50" : "bg-secondary/20"
              )}
            />
          ))}
        </div>

        {/* Bottom Actions */}
        <div className="flex items-center justify-between pt-2">
          <button
            onClick={completeWizard}
            className="text-xs font-semibold text-secondary hover:text-foreground transition-colors"
          >
            Skip Tour
          </button>

          <Button onClick={handleNext} className="inline-flex items-center gap-2">
            {currentStepIndex === STEPS.length - 1 ? (
              <>
                <span>Get Started</span>
                <Check className="h-4 w-4" />
              </>
            ) : (
              <>
                <span>Next Step</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
