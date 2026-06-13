"use client";

import { useEffect, useState } from "react";
import Joyride, { CallBackProps, STATUS, Step } from "react-joyride";

export function GuidedTour() {
  const [run, setRun] = useState(false);

  useEffect(() => {
    const hasSeenTour = localStorage.getItem("metis_tour_seen");
    if (!hasSeenTour) {
      setRun(true);
    }
  }, []);

  const handleJoyrideCallback = (data: CallBackProps) => {
    const { status } = data;
    const finishedStatuses: string[] = [STATUS.FINISHED, STATUS.SKIPPED];

    if (finishedStatuses.includes(status)) {
      setRun(false);
      localStorage.setItem("metis_tour_seen", "true");
    }
  };

  const steps: Step[] = [
    {
      target: "body",
      placement: "center",
      content: (
        <div className="space-y-2 text-left">
          <h3 className="font-bold text-lg">Welcome to Metis</h3>
          <p className="text-sm">Let's take a quick 3-minute tour of your enterprise architecture workspace.</p>
        </div>
      ),
    },
    {
      target: ".tour-step-requirements",
      content: "Start here: Extract actionable technical requirements from business prompts automatically.",
    },
    {
      target: ".tour-step-architecture",
      content: "View the AI-generated architecture components, databases, and APIs.",
    },
    {
      target: ".tour-step-risk",
      content: "Identify security and performance risks instantly.",
    },
    {
      target: ".tour-step-compliance",
      content: "Map your architecture to SOC2, HIPAA, and PCI-DSS controls.",
    },
    {
      target: ".tour-step-adrs",
      content: "Auto-generate Architecture Decision Records for every major trade-off.",
    },
    {
      target: ".tour-step-quality",
      content: "Measure architecture quality with deterministic benchmark scores.",
    }
  ];

  if (!run) return null;

  return (
    <Joyride
      steps={steps}
      run={run}
      continuous
      scrollToFirstStep
      showProgress
      showSkipButton
      callback={handleJoyrideCallback}
      styles={{
        options: {
          primaryColor: '#2563eb', // text-primary equivalent (blue-600)
          textColor: '#1f2937',
          backgroundColor: '#ffffff',
          arrowColor: '#ffffff',
          overlayColor: 'rgba(0, 0, 0, 0.4)',
        },
        tooltip: {
          borderRadius: '1rem',
          padding: '1rem',
        },
        buttonNext: {
          borderRadius: '0.5rem',
          fontWeight: 'bold',
        },
        buttonSkip: {
          color: '#6b7280',
        }
      }}
    />
  );
}
