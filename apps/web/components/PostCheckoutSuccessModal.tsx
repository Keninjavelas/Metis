"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, X } from "lucide-react";

import { Badge, Button } from "@/components/ui";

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md space-y-4 rounded-xl border border-border bg-surface p-5 shadow-2xl">
        <button
          onClick={() => setIsOpen(false)}
          className="absolute right-3 top-3 rounded-lg p-1 text-secondary hover:bg-secondary/10 hover:text-foreground"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-green-500/10 text-green-600 dark:text-green-400">
          <CheckCircle2 className="h-5 w-5" />
        </div>

        <div className="space-y-2">
          <Badge tone="olive">Checkout returned</Badge>
          <h2 className="text-lg font-semibold text-foreground">Thanks for your purchase</h2>
          <p className="text-sm leading-relaxed text-secondary">
            Lemon Squeezy is confirming the subscription. Your plan and usage limits update after its webhook reaches
            Metis, which usually takes a few moments.
          </p>
        </div>

        <div className="rounded-lg border border-border bg-background p-3 text-xs leading-relaxed text-secondary">
          If the plan on the billing page does not change, refresh it or contact{" "}
          <a href="mailto:sales@metis.ai" className="font-medium text-primary hover:underline">
            sales@metis.ai
          </a>
          . No payment details are stored by Metis.
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setIsOpen(false)} className="rounded-lg">
            Close
          </Button>
          <Link href="/settings/billing">
            <Button onClick={() => setIsOpen(false)} className="rounded-lg">
              View billing
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
