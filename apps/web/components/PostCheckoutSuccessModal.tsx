"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, X } from "lucide-react";

import { Button } from "@/components/ui";

export function PostCheckoutSuccessModal() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("checkout") === "success" || urlParams.get("payment") === "success") {
      setIsOpen(true);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-md border border-border bg-background p-6 shadow-2xl">
        <button
          onClick={() => setIsOpen(false)}
          className="absolute right-4 top-4 text-secondary transition-colors hover:text-foreground"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex h-12 w-12 items-center justify-center border border-accent/40 text-accent">
          <CheckCircle2 className="h-5 w-5" />
        </div>

        <div className="mt-5 space-y-3">
          <span className="tag tag-accent">Checkout returned</span>
          <h2 className="font-display text-3xl leading-none text-foreground">Thank you for your purchase.</h2>
          <p className="text-sm leading-relaxed text-secondary">
            Lemon Squeezy is confirming the subscription. Your plan and usage limits update after its webhook reaches
            Metis, which usually takes a few moments.
          </p>
        </div>

        <div className="mt-5 border border-border bg-surface p-3 text-xs leading-relaxed text-secondary">
          If the plan on the billing page does not change, refresh it or contact{" "}
          <a href="mailto:sales@metis.ai" className="text-primary link-underline">
            sales@metis.ai
          </a>
          . No payment details are stored by Metis.
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setIsOpen(false)}>
            Close
          </Button>
          <Button asChild onClick={() => setIsOpen(false)}>
            <Link href="/settings/billing">View billing</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
