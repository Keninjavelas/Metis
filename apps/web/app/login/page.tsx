"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  ShieldCheck,
  Zap,
  ArrowRight,
  Loader2,
  Moon,
  Sun,
  FlaskConical,
} from "lucide-react";
import { Button, Input, Badge } from "@/components/ui";
import { motion } from "framer-motion";
import { useTheme } from "@/lib/theme-context";
import { fetchClient } from "@/lib/api/client";

const DEMO_EMAIL = "guest@metis.local";
const DEMO_PASSWORD = "metis-guest";

export default function LoginPage() {
  const router = useRouter();
  const { user, login, signup, theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<"guest" | "hackathon" | null>(null);

  useEffect(() => {
    if (user) {
      router.replace("/");
    }
  }, [user, router]);

  const seedHackathon = async () => {
    const seeded = await fetchClient("/api/hackathon/seed", { method: "POST" });
    localStorage.setItem("metis_hackathon_mode", "true");
    router.replace(`/projects/${seeded.project_id}?run=${seeded.run_id}&hackathon=1`);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email.trim(), password);
      localStorage.removeItem("metis_hackathon_mode");
      router.replace("/");
    } catch (err: any) {
      setError(err.message || "Login failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await signup(email.trim(), fullName, password);
      router.replace("/");
    } catch (err: any) {
      setError(err.message || "Signup failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async (kind: "guest" | "hackathon") => {
    setError(null);
    setDemoLoading(kind);
    try {
      await login(DEMO_EMAIL, DEMO_PASSWORD);
      if (kind === "hackathon") {
        await seedHackathon();
      } else {
        localStorage.removeItem("metis_hackathon_mode");
        router.replace("/");
      }
    } catch (err: any) {
      setError(
        err.message === "Invalid email or password."
          ? "The demo workspace is not seeded on this deployment. Run `python -m scripts.seed_guests` or create an account."
          : err.message || "Could not start the demo."
      );
    } finally {
      setDemoLoading(null);
    }
  };

  const busy = loading || demoLoading !== null;

  return (
    <div className="flex min-h-screen bg-background">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle color theme"
        className="fixed right-5 top-5 z-50 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-secondary transition-colors hover:text-foreground"
      >
        {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      {/* Brand panel */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-primary p-16 text-white lg:flex">
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10">
            <Building2 className="h-5 w-5" />
          </div>
          <span className="text-xl font-black uppercase tracking-tight">Metis</span>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <h1 className="text-5xl font-black leading-[0.95] tracking-tight">
            Design the system. <br />
            <span className="text-white/40">Ship the evidence.</span>
          </h1>
          <p className="text-base font-medium leading-relaxed text-white/75">
            A solution-engineering workspace that turns requirements into validated
            architecture, with traceability and guardrails built in.
          </p>
          <div className="grid gap-5 pt-4">
            <FeatureItem
              icon={Zap}
              title="AI-native design"
              desc="Go from requirement to reviewed architecture in minutes."
            />
            <FeatureItem
              icon={ShieldCheck}
              title="Compliance guardrails"
              desc="Map decisions to SOC 2, HIPAA, and PCI-DSS controls."
            />
          </div>
        </div>

        <div className="relative z-10 flex gap-8 border-t border-white/10 pt-6 text-[11px] font-bold uppercase tracking-[0.2em] text-white/40">
          <span>Local-first</span>
          <span>Auditable</span>
          <span>BYOK</span>
        </div>

        <div className="pointer-events-none absolute -right-40 top-1/3 h-[560px] w-[560px] rounded-full bg-white/10 blur-[120px]" />
      </div>

      {/* Auth panel */}
      <div className="flex w-full items-center justify-center px-5 py-12 lg:w-1/2">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md space-y-7"
        >
          <div className="space-y-2">
            <Badge tone="primary" className="rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em]">
              Workspace Access
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              {mode === "login" ? "Sign in to Metis" : "Create your workspace"}
            </h2>
            <p className="text-sm text-secondary">
              {mode === "login"
                ? "Use your account credentials to continue."
                : "Start a new organization workspace. You will be the first admin."}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/25 bg-red-500/10 p-3 text-sm font-medium text-red-500"
            >
              {error}
            </div>
          )}

          {mode === "login" ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
              <div className="space-y-2">
                <label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider text-secondary">
                  Email or username
                </label>
                <Input
                  id="email"
                  name="email"
                  type="text"
                  inputMode="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="h-12 text-base"
                  required
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="password" className="text-xs font-semibold uppercase tracking-wider text-secondary">
                  Password
                </label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
                  className="h-12 text-base"
                  required
                />
              </div>
              <Button type="submit" className="h-12 w-full" disabled={busy}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign in
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSignupSubmit} className="space-y-4" noValidate>
              <div className="space-y-2">
                <label htmlFor="fullName" className="text-xs font-semibold uppercase tracking-wider text-secondary">
                  Full name
                </label>
                <Input
                  id="fullName"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Jane Smith"
                  className="h-12 text-base"
                  required
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="signup-email" className="text-xs font-semibold uppercase tracking-wider text-secondary">
                  Work email
                </label>
                <Input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="h-12 text-base"
                  required
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="signup-password" className="text-xs font-semibold uppercase tracking-wider text-secondary">
                  Password
                </label>
                <Input
                  id="signup-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="h-12 text-base"
                  required
                  minLength={8}
                />
              </div>
              <Button type="submit" className="h-12 w-full" disabled={busy}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating workspace...
                  </>
                ) : (
                  <>
                    Create workspace
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          )}

          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setError(null);
            }}
            className="text-sm font-semibold text-secondary transition-colors hover:text-foreground"
          >
            {mode === "login"
              ? "Don't have an account? Create one"
              : "Already have an account? Sign in"}
          </button>

          <div className="space-y-3 rounded-2xl border border-border bg-surface/60 p-4">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-amber-500" />
              <p className="text-xs font-bold uppercase tracking-wider text-secondary">
                Try it without an account
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full text-sm"
                disabled={busy}
                onClick={() => handleDemo("guest")}
              >
                {demoLoading === "guest" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Demo workspace
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full text-sm"
                disabled={busy}
                onClick={() => handleDemo("hackathon")}
              >
                {demoLoading === "hackathon" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Hackathon demo
              </Button>
            </div>
            <p className="text-[11px] leading-relaxed text-secondary/70">
              The demo workspace is seeded with sample projects, runs, and outputs.
              Local development credentials:{" "}
              <code className="rounded bg-secondary/10 px-1 py-0.5 font-mono">guest@metis.local</code>{" "}
              /{" "}
              <code className="rounded bg-secondary/10 px-1 py-0.5 font-mono">metis-guest</code>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function FeatureItem({ icon: Icon, title, desc }: any) {
  return (
    <div className="flex gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10">
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <h3 className="text-sm font-bold">{title}</h3>
        <p className="text-sm leading-relaxed text-white/60">{desc}</p>
      </div>
    </div>
  );
}
