"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { API_BASE_URL } from "@/lib/api/client";

type CallbackState =
  | { status: "working"; title: string; detail: string }
  | { status: "success"; title: string; detail: string }
  | { status: "error"; title: string; detail: string };

export default function OAuthCallbackPage() {
  const router = useRouter();
  const [state, setState] = useState<CallbackState>({
    status: "working",
    title: "Authenticating…",
    detail: "Establishing secure session.",
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verificationToken = params.get("verify");

    if (verificationToken) {
      setState({
        status: "working",
        title: "Verifying email…",
        detail: "Confirming your address with Metis.",
      });
      fetch(`${API_BASE_URL}/auth/verify-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: verificationToken }),
      })
        .then(async (response) => {
          if (!response.ok) {
            const payload = await response.json().catch(() => null);
            throw new Error(
              typeof payload?.detail === "string"
                ? payload.detail
                : "This verification link is invalid or has expired."
            );
          }
          window.history.replaceState(null, "", "/login/callback");
          setState({
            status: "success",
            title: "Email verified",
            detail: "Your address is confirmed. You can sign in now.",
          });
        })
        .catch((error: Error) => {
          setState({
            status: "error",
            title: "Verification failed",
            detail: error.message,
          });
        });
      return;
    }

    const hash = window.location.hash;
    const hashParams = new URLSearchParams(hash.substring(1));
    const token = hashParams.get("token");

    if (token) {
      try {
        localStorage.setItem("metis_auth", JSON.stringify({ access_token: token }));
        window.history.replaceState(null, "", "/login/callback");
        router.push("/");
      } catch (e) {
        console.error("Failed to process auth token", e);
        setState({
          status: "error",
          title: "Authentication failed",
          detail: "Failed to establish secure session.",
        });
      }
    } else {
      setState({
        status: "error",
        title: "Authentication failed",
        detail: "No verification or authentication token was received.",
      });
    }
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 text-center shadow-float">
        <div className="flex items-baseline justify-center gap-2">
          <span className="font-display text-2xl leading-none tracking-tight text-foreground">Metis</span>
          <span className="h-3 w-px bg-border" aria-hidden />
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-secondary">Access</span>
        </div>

        {state.status === "working" && (
          <>
            <div className="mx-auto mt-10 h-10 w-10 animate-spin border border-primary border-t-transparent" />
            <h2 className="mt-6 font-display text-2xl text-foreground">{state.title}</h2>
            <p className="mt-2 text-sm text-secondary">{state.detail}</p>
          </>
        )}

        {state.status === "success" && (
          <>
            <CheckCircle2 className="mx-auto mt-10 h-10 w-10 text-accent" />
            <h2 className="mt-6 font-display text-2xl text-foreground">{state.title}</h2>
            <p className="mt-2 text-sm text-secondary">{state.detail}</p>
            <button
              onClick={() => router.push("/login")}
              className="btn btn-secondary mt-6 w-full"
            >
              Go to sign in
            </button>
          </>
        )}

        {state.status === "error" && (
          <>
            <span className="mx-auto mt-10 flex h-10 w-10 items-center justify-center border border-primary font-display text-xl text-primary">!</span>
            <h2 className="mt-6 font-display text-2xl text-foreground">{state.title}</h2>
            <p className="mt-2 text-sm text-secondary">{state.detail}</p>
            <button
              onClick={() => router.push("/login")}
              className="btn btn-secondary mt-6 w-full"
            >
              Return to sign in
            </button>
          </>
        )}
      </div>
    </div>
  );
}
