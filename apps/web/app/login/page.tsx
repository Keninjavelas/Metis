"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, CheckCircle2, Loader2, Moon, Sun } from "lucide-react";
import { motion } from "framer-motion";
import { useTheme } from "@/lib/theme-context";
import { fetchClient } from "@/lib/api/client";

const DEMO_EMAIL = "guest@metis.local";
const DEMO_PASSWORD = "metis-guest";

type AuthMode = "login" | "signup" | "forgot" | "reset";

const MODE_META: Record<
  AuthMode,
  { index: string; label: string; title: string; copy: string }
> = {
  login: {
    index: "01",
    label: "Sign in",
    title: "Sign in.",
    copy: "Use your account credentials to continue into the workspace.",
  },
  signup: {
    index: "02",
    label: "Create account",
    title: "Create account.",
    copy: "Start a new organization workspace. You will be the first admin.",
  },
  forgot: {
    index: "03",
    label: "Recover access",
    title: "Recover access.",
    copy: "Enter your work email and we will send you a reset link.",
  },
  reset: {
    index: "04",
    label: "New password",
    title: "New password.",
    copy: "Your reset link is valid for a limited time. Choose a new password below.",
  },
};

const PRINCIPLES = [
  { index: "01", title: "Review before you commit", meta: "Human in the loop" },
  { index: "02", title: "Evidence over assertion", meta: "Artifacts, not opinions" },
  { index: "03", title: "Guardrails, not gatekeeping", meta: "SOC 2 · HIPAA · PCI" },
];

export default function LoginPage() {
  const router = useRouter();
  const { user, login, signup, theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<"guest" | "hackathon" | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (user) {
      router.replace("/");
    }
  }, [user, router]);

  useEffect(() => {
    // The reset link emailed by the API is /login?reset=<token>. Read it from
    // window instead of useSearchParams so this page can stay statically
    // rendered, then strip it from the address bar.
    const params = new URLSearchParams(window.location.search);
    const token = params.get("reset");
    if (token) {
      setResetToken(token);
      setMode("reset");
      window.history.replaceState(null, "", "/login");
    }
  }, []);

  const seedHackathon = async () => {
    const seeded = await fetchClient("/api/hackathon/seed", { method: "POST" });
    localStorage.setItem("metis_hackathon_mode", "true");
    router.replace(`/projects/${seeded.project_id}?run=${seeded.run_id}&hackathon=1`);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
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
    setNotice(null);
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

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const result = await fetchClient("/auth/password/reset/request", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      setNotice(
        result?.message ||
          "If that email is registered, a reset link has been sent."
      );
    } catch (err: any) {
      setError(err.message || "Could not request a password reset.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await fetchClient("/auth/password/reset/confirm", {
        method: "POST",
        body: JSON.stringify({ token: resetToken, new_password: password }),
      });
      setPassword("");
      setConfirmPassword("");
      setResetToken("");
      setMode("login");
      setNotice("Password updated. Sign in with your new password.");
    } catch (err: any) {
      setError(err.message || "Could not reset your password.");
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
          ? "This demo isn’t available on this deployment yet. Create an account and you’ll get the same workspace."
          : err.message || "Could not start the demo. Please try again."
      );
    } finally {
      setDemoLoading(null);
    }
  };

  const resetMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const busy = loading || demoLoading !== null;
  const meta = MODE_META[mode];

  return (
    <div className="relative min-h-screen bg-background lg:grid lg:grid-cols-[1.08fr_1fr]">
      {/* Manifesto */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-foreground px-12 py-9 text-background lg:flex xl:px-16">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-28 h-[420px] w-[420px] rounded-full bg-primary/25 blur-[110px]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 -left-20 h-[360px] w-[360px] rounded-full bg-amber-400/15 blur-[110px]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
            backgroundSize: "80px 80px",
          }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-background font-display text-lg leading-none text-foreground">
              M
            </span>
            <span className="font-display text-[1.6rem] leading-none tracking-[-0.03em]">Metis</span>
            <span className="ml-1 rounded-full border border-background/20 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-background/55">
              Workspace
            </span>
          </div>
          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-background/40">
            Architecture intelligence
          </span>
        </div>

        <div className="relative z-10 max-w-xl py-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-background/15 bg-background/[0.06] px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-background/60">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
            Solution engineering workspace
          </div>
          <h1 className="mt-6 font-display text-[clamp(3.1rem,4.8vw,5.25rem)] leading-[0.9] tracking-[-0.04em]">
            Architecture,
            <br />
            <em className="text-primary">considered.</em>
          </h1>
          <p className="mt-6 max-w-[44ch] text-[15px] leading-relaxed text-background/60">
            Metis turns requirements into validated architecture — reviewed, traceable,
            and ready for the room where decisions get made.
          </p>

          <div className="relative mt-8 rounded-2xl border border-background/15 bg-background/[0.06] p-5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55)] backdrop-blur-md">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.1em] text-background/45">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
                Run 04 · E-Commerce
              </div>
              <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-300">
                Completed
              </span>
            </div>

            <div className="mt-4 flex items-end justify-between gap-6">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-background/40">
                  Health index
                </p>
                <p className="mt-1 font-display text-[3.4rem] leading-none tracking-[-0.05em]">
                  85<span className="ml-1 text-sm text-background/35">/100</span>
                </p>
              </div>
              <div className="flex-1 space-y-2.5 pb-1">
                {[
                  { label: "Security", value: 90 },
                  { label: "Scalability", value: 80 },
                  { label: "Cost efficiency", value: 80 },
                ].map((metric) => (
                  <div key={metric.label}>
                    <div className="mb-1 flex items-center justify-between text-[10px] text-background/45">
                      <span>{metric.label}</span>
                      <span className="font-mono tabular-nums text-background/70">{metric.value}</span>
                    </div>
                    <div className="h-1 overflow-hidden rounded-full bg-background/10">
                      <div
                        className="h-full rounded-full bg-background/70"
                        style={{ width: `${metric.value}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-background/10 pt-3 text-[10px] text-background/40">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3 w-3 text-emerald-300/80" />
                12 artifacts reviewed
              </span>
              <span>PCI DSS · SOC 2</span>
            </div>

            <div className="absolute -right-4 -top-4 hidden items-center gap-1.5 rounded-full border border-background/15 bg-background px-2.5 py-1 text-[10px] font-semibold text-foreground shadow-float xl:inline-flex">
              <CheckCircle2 className="h-3 w-3 text-accent" />
              Review ready
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-end justify-between gap-6 border-t border-background/10 pt-5">
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[10px] font-medium text-background/40">
            {PRINCIPLES.map((principle) => (
              <span key={principle.index} className="inline-flex items-center gap-1.5">
                <span className="h-1 w-1 rounded-full bg-primary/70" aria-hidden />
                {principle.title}
              </span>
            ))}
          </div>
          <BrandSeal />
        </div>
      </aside>

      {/* Access panel */}
      <section className="relative flex min-h-screen flex-col">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5 sm:px-8 lg:px-10">
          <div className="flex items-center gap-2.5 lg:hidden">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-foreground font-display text-sm text-background">
              M
            </span>
            <span className="font-display text-xl leading-none tracking-[-0.03em]">Metis</span>
          </div>
          <div className="hidden items-center gap-2 text-[12px] text-secondary lg:flex">
            <span className="font-medium text-foreground/80">Metis</span>
            <span className="text-border">/</span>
            <span>Workspace access</span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-secondary transition-colors hover:border-foreground/20 hover:bg-surface hover:text-foreground"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 py-12 sm:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[420px]"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
              {meta.label}
            </div>

            <h1 className="mt-5 font-display text-[2.7rem] leading-[0.95] tracking-[-0.035em] text-foreground sm:text-[3rem]">
              {meta.title}
            </h1>
            <p className="mt-3 max-w-sm text-[13.5px] leading-relaxed text-secondary">{meta.copy}</p>

            {error && (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-primary/25 bg-primary/[0.05] px-4 py-3 text-[13px] leading-relaxed text-foreground"
              >
                {error}
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="mt-6 rounded-xl border border-accent/25 bg-accent/[0.06] px-4 py-3 text-[13px] leading-relaxed text-foreground"
              >
                {notice}
              </div>
            )}

            <div className="mt-9">
              {mode === "login" && (
                <form onSubmit={handleLoginSubmit} className="space-y-6" noValidate>
                  <div>
                    <label htmlFor="email" className="field-label">
                      Email or username
                    </label>
                    <input
                      id="email"
                      name="email"
                      type="text"
                      inputMode="email"
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="input-line h-11"
                      required
                    />
                  </div>
                  <div>
                    <div className="flex items-baseline justify-between gap-4">
                      <label htmlFor="password" className="field-label mb-0">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => resetMode("forgot")}
                        className="font-mono text-2xs uppercase tracking-[0.14em] text-primary transition-opacity hover:opacity-70"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <input
                      id="password"
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Your password"
                      className="input-line mt-2 h-11"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary h-12 w-full justify-between px-5"
                    disabled={busy || !hydrated}
                  >
                    {loading ? (
                      <span className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Signing in…
                      </span>
                    ) : (
                      <>
                        <span>Sign in</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {mode === "signup" && (
                <form onSubmit={handleSignupSubmit} className="space-y-6" noValidate>
                  <div>
                    <label htmlFor="fullName" className="field-label">
                      Full name
                    </label>
                    <input
                      id="fullName"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Jane Smith"
                      className="input-line h-11"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="signup-email" className="field-label">
                      Work email
                    </label>
                    <input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="input-line h-11"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="signup-password" className="field-label">
                      Password
                    </label>
                    <input
                      id="signup-password"
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="input-line h-11"
                      required
                      minLength={8}
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary h-12 w-full justify-between px-5"
                    disabled={busy || !hydrated}
                  >
                    {loading ? (
                      <span className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Creating workspace…
                      </span>
                    ) : (
                      <>
                        <span>Create workspace</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {mode === "forgot" && (
                <form onSubmit={handleForgotSubmit} className="space-y-6" noValidate>
                  <div>
                    <label htmlFor="forgot-email" className="field-label">
                      Work email
                    </label>
                    <input
                      id="forgot-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="input-line h-11"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary h-12 w-full justify-between px-5"
                    disabled={loading || !hydrated}
                  >
                    {loading ? (
                      <span className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Sending reset link…
                      </span>
                    ) : (
                      <>
                        <span>Send reset link</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {mode === "reset" && (
                <form onSubmit={handleResetSubmit} className="space-y-6" noValidate>
                  <div>
                    <label htmlFor="reset-password" className="field-label">
                      New password
                    </label>
                    <input
                      id="reset-password"
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="input-line h-11"
                      required
                      minLength={8}
                    />
                  </div>
                  <div>
                    <label htmlFor="reset-confirm" className="field-label">
                      Confirm new password
                    </label>
                    <input
                      id="reset-confirm"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat your new password"
                      className="input-line h-11"
                      required
                      minLength={8}
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary h-12 w-full justify-between px-5"
                    disabled={loading || !resetToken || !hydrated}
                  >
                    {loading ? (
                      <span className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Updating password…
                      </span>
                    ) : (
                      <>
                        <span>Update password</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (mode === "forgot" || mode === "reset") {
                  setMode("login");
                  setResetToken("");
                  setConfirmPassword("");
                } else {
                  setMode(mode === "login" ? "signup" : "login");
                }
                setError(null);
                setNotice(null);
              }}
              className="link-underline mt-7 font-mono text-2xs uppercase tracking-[0.16em] text-secondary transition-colors hover:text-foreground"
            >
              {mode === "login" && "No account? Create one"}
              {mode === "signup" && "Already have an account? Sign in"}
              {(mode === "forgot" || mode === "reset") && "Back to sign in"}
            </button>

            {mode !== "forgot" && mode !== "reset" && (
              <div className="mt-8 rounded-2xl border border-border bg-surface p-4 shadow-card">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[12.5px] font-semibold text-foreground">Explore without an account</p>
                    <p className="mt-0.5 text-[11px] text-secondary">Two guided demos. No setup required.</p>
                  </div>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                    Live
                  </span>
                </div>

                <div className="mt-3 space-y-2">
                  <button
                    type="button"
                    aria-label="Demo workspace"
                    className="group flex w-full items-center gap-3 rounded-xl border border-primary/20 bg-primary/[0.035] p-3 text-left transition-all hover:border-primary/40 hover:bg-primary/[0.06] disabled:opacity-50"
                    disabled={busy || !hydrated}
                    onClick={() => handleDemo("guest")}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 font-mono text-[10px] font-medium text-primary">
                      01
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] font-semibold leading-tight text-foreground">
                        Demo workspace
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-secondary">
                        Five projects with completed reviews.
                      </span>
                    </span>
                    {demoLoading === "guest" ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                    ) : (
                      <ArrowRight className="h-4 w-4 shrink-0 text-primary transition-transform duration-300 group-hover:translate-x-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    aria-label="Hackathon demo"
                    className="group flex w-full items-center gap-3 rounded-xl border border-border bg-surface-elevated p-3 text-left transition-all hover:border-foreground/20 disabled:opacity-50"
                    disabled={busy || !hydrated}
                    onClick={() => handleDemo("hackathon")}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-foreground/[0.05] font-mono text-[10px] font-medium text-secondary">
                      02
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] font-semibold leading-tight text-foreground">
                        Hackathon demo
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-secondary">
                        A fresh run, streamed end to end.
                      </span>
                    </span>
                    {demoLoading === "hackathon" ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-secondary transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
                    )}
                  </button>
                </div>

                {demoLoading ? (
                  <p
                    role="status"
                    className="mt-3 flex items-start gap-2 rounded-lg bg-primary/[0.05] px-3 py-2 text-[11px] leading-snug text-secondary"
                  >
                    <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin text-primary" />
                    Waking the workspace. The free API sleeps when idle — the first load can take up to a minute.
                  </p>
                ) : null}
              </div>
            )}
          </motion.div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 font-mono text-[8px] uppercase tracking-[0.2em] text-secondary sm:px-8 lg:px-10">
          <span>Metis — Solution engineering</span>
          <span>Local-first · Auditable · BYOK</span>
        </div>
      </section>
    </div>
  );
}

function BrandSeal() {
  return (
    <div className="relative flex h-20 w-20 items-center justify-center" aria-hidden>
      <svg viewBox="0 0 200 200" className="seal-spin absolute inset-0 h-full w-full text-background/40">
        <defs>
          <path id="login-seal-ring" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
        </defs>
        <text className="fill-current font-mono" fontSize="9" letterSpacing="4">
          <textPath href="#login-seal-ring">
            METIS · SOLUTION ENGINEERING · REVIEWED · TRACEABLE · AUDITABLE ·
          </textPath>
        </text>
      </svg>
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary font-mono text-[10px] font-semibold text-primary-foreground shadow-float">
        M
      </span>
    </div>
  );
}
