"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useTheme } from "@/lib/theme-context";

export default function OAuthCallbackPage() {
  const router = useRouter();
  const { setAuthToken } = useTheme(); // Assuming we expose a way to set the token manually, or we can just use localStorage directly for now.
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // 1. Extract token from URL hash fragment (#token=ey...)
    const hash = window.location.hash;
    const params = new URLSearchParams(hash.substring(1));
    const token = params.get("token");

    if (token) {
      try {
        // 2. Save token to localStorage (matching how lib/api/client.ts reads it)
        localStorage.setItem("metis_auth", JSON.stringify({ access_token: token }));
        
        // 3. Clear URL hash for security
        window.history.replaceState(null, "", "/login/callback");
        
        // 4. Redirect to dashboard
        router.push("/");
      } catch (e) {
        console.error("Failed to process auth token", e);
        setError("Failed to establish secure session.");
      }
    } else {
      setError("No authentication token received from identity provider.");
    }
  }, [router, setAuthToken]);

  return (
    <div className="flex h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-6 text-center">
        {error ? (
          <div className="space-y-4">
            <div className="h-16 w-16 rounded-full bg-red-500/10 flex items-center justify-center mx-auto text-red-500 text-2xl font-black">!</div>
            <h2 className="text-xl font-bold text-foreground">Authentication Failed</h2>
            <p className="text-secondary font-medium">{error}</p>
            <button 
              onClick={() => router.push("/login")}
              className="px-6 py-2 rounded-xl border border-border/40 font-bold hover:bg-secondary/5 transition-colors"
            >
              Return to Login
            </button>
          </div>
        ) : (
          <>
            <div className="h-16 w-16 rounded-full border-4 border-primary border-t-transparent animate-spin" />
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-foreground">Authenticating...</h2>
              <p className="text-secondary font-medium">Establishing secure session.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
