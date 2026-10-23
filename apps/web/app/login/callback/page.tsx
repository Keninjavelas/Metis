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
    title: "Authenticating...",
    detail: "Establishing secure session.",
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verificationToken = params.get("verify");

    if (verificationToken) {
      setState({
        status: "working",
        title: "Verifying email...",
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
    <div className="flex h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-6 text-center">
        {state.status === "working" && (
          <>
            <div className="h-16 w-16 rounded-full border-4 border-primary border-t-transparent animate-spin" />
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-foreground">{state.title}</h2>
              <p className="text-secondary font-medium">{state.detail}</p>
            </div>
          </>
        )}

        {state.status === "success" && (
          <div className="space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-500/10 text-green-500">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-bold text-foreground">{state.title}</h2>
            <p className="text-secondary font-medium">{state.detail}</p>
            <button
              onClick={() => router.push("/login")}
              className="px-6 py-2 rounded-xl border border-border/40 font-bold hover:bg-secondary/5 transition-colors"
            >
              Go to sign in
            </button>
          </div>
        )}

        {state.status === "error" && (
          <div className="space-y-4">
            <div className="h-16 w-16 rounded-full bg-red-500/10 flex items-center justify-center mx-auto text-red-500 text-2xl font-black">!</div>
            <h2 className="text-xl font-bold text-foreground">{state.title}</h2>
            <p className="text-secondary font-medium">{state.detail}</p>
            <button
              onClick={() => router.push("/login")}
              className="px-6 py-2 rounded-xl border border-border/40 font-bold hover:bg-secondary/5 transition-colors"
            >
              Return to Login
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
