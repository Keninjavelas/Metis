"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2, RefreshCw, WifiOff } from "lucide-react";
import { subscribeToApiStatus, warmupApi, type ApiConnectionState } from "@/lib/api/client";

type ToastState = ApiConnectionState | "hidden" | "connected";

export function ApiStatusToast() {
  const [state, setState] = useState<ToastState>("hidden");
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef<ToastState>("hidden");

  stateRef.current = state;

  const clearHide = () => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };

  useEffect(() => {
    return subscribeToApiStatus((next) => {
      if (next === "waking") {
        if (stateRef.current === "hidden" || stateRef.current === "connected") {
          startedAt.current = Date.now();
          setElapsed(0);
        }
        clearHide();
        setState("waking");
        return;
      }

      if (next === "online") {
        if (stateRef.current === "waking" || stateRef.current === "offline") {
          setState("connected");
          clearHide();
          hideTimer.current = setTimeout(() => setState("hidden"), 2_600);
        }
        return;
      }

      clearHide();
      setState("offline");
    });
  }, []);

  useEffect(() => {
    if (state !== "waking") return;
    const timer = setInterval(() => {
      setElapsed(Math.max(0, Math.round((Date.now() - startedAt.current) / 1000)));
    }, 500);
    return () => clearInterval(timer);
  }, [state]);

  useEffect(() => () => clearHide(), []);

  const retry = useCallback(() => {
    startedAt.current = Date.now();
    setElapsed(0);
    setState("waking");
    void warmupApi(true);
  }, []);

  if (state === "hidden") return null;

  const waking = state === "waking";
  const connected = state === "connected";

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="api-status"
      className="fixed bottom-4 left-4 right-4 z-[120] overflow-hidden rounded-2xl border border-border bg-background/95 shadow-[0_24px_60px_-24px_rgba(20,16,10,0.45)] backdrop-blur-xl sm:bottom-6 sm:left-auto sm:right-6 sm:w-[366px]"
    >
      <div className="flex items-start gap-3 px-4 py-3.5">
        <span
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
            connected
              ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
              : waking
                ? "bg-primary/10 text-primary"
                : "bg-amber-500/12 text-amber-600 dark:text-amber-400"
          }`}
        >
          {connected ? (
            <Check className="h-4 w-4" />
          ) : waking ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <WifiOff className="h-4 w-4" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[13px] font-semibold text-foreground">
              {connected ? "Workspace connected" : waking ? "Waking the workspace" : "Can’t reach the workspace"}
            </p>
            {waking && elapsed > 0 ? (
              <span className="font-mono text-[10px] tabular-nums text-secondary">{elapsed}s</span>
            ) : null}
          </div>
          <p className="mt-0.5 text-[12px] leading-snug text-secondary">
            {connected
              ? "You’re connected. Everything is ready."
              : waking
                ? "The free API sleeps when idle. First load can take up to a minute — your click is still working."
                : "Check your connection or try again. No work is lost."}
          </p>
          {!connected && !waking ? (
            <button
              type="button"
              onClick={retry}
              className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-foreground/40 hover:bg-surface"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          ) : null}
        </div>
      </div>

      {waking ? (
        <div className="relative h-0.5 w-full overflow-hidden bg-primary/10">
          <span className="api-status-track absolute inset-y-0 w-1/3 rounded-full bg-primary" />
        </div>
      ) : null}
    </div>
  );
}
