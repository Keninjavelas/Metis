"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { MessageSquare } from "lucide-react";

const FeedbackDialog = dynamic(
  () => import("@/components/feedback-modal").then((mod) => mod.FeedbackModal),
  { ssr: false }
);

export function FeedbackTrigger() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const openDialog = () => {
    setMounted(true);
    setOpen(true);
  };

  const preload = () => {
    if (!mounted) void import("@/components/feedback-modal");
  };

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        onPointerEnter={preload}
        onFocus={preload}
        className="fixed bottom-24 right-6 z-50 flex h-12 w-12 items-center justify-center border border-foreground bg-foreground text-background shadow-plate transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground"
        aria-label="Send feedback"
      >
        <MessageSquare className="h-5 w-5" />
      </button>
      {mounted && <FeedbackDialog open={open} onClose={() => setOpen(false)} />}
    </>
  );
}
