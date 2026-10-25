"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Loader2, Moon, Sun } from "lucide-react";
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
          ? "The demo workspace is not seeded on this deployment. Run `python -m scripts.seed_guests` or create an account."
          : err.message || "Could not start the demo."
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
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
            backgroundSize: "72px 72px",
          }}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-24 -left-10 select-none font-display text-[22rem] leading-none tracking-[-0.08em] text-transparent"
          style={{ WebkitTextStroke: "1px rgb(var(--background) / 0.14)" }}
        >
          M
        </span>

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="font-display text-[1.9rem] leading-none tracking-[-0.03em]">Metis</span>
            <span className="mt-1 h-2 w-2 bg-primary" aria-hidden />
          </div>
          <span className="font-mono text-[8px] uppercase tracking-[0.24em] text-background/45">
            Architecture intelligence — 001
          </span>
        </div>

        <div className="relative z-10 max-w-xl py-12">
          <div className="flex items-center gap-3">
            <span className="h-px w-8 bg-primary" aria-hidden />
            <span className="eyebrow text-background/50">Solution engineering workspace</span>
          </div>
          <h1 className="mt-7 font-display text-[clamp(3.4rem,5.2vw,5.75rem)] leading-[0.88] tracking-[-0.04em]">
            Architecture,
            <br />
            <em className="text-primary">considered.</em>
          </h1>
          <p className="mt-8 max-w-[42ch] font-body text-[15px] leading-relaxed text-background/60">
            Metis turns requirements into validated architecture — reviewed, traceable,
            and ready for the room where decisions get made.
          </p>

          <div className="mt-12 border-t border-background/20">
            {PRINCIPLES.map((principle) => (
              <div
                key={principle.index}
                className="grid grid-cols-[2.25rem_1fr] gap-4 border-b border-background/20 py-4"
              >
                <span className="font-mono text-[9px] tracking-[0.14em] text-primary">
                  {principle.index}
                </span>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                  <span className="font-body text-sm font-medium text-background">
                    {principle.title}
                  </span>
                  <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-background/40">
                    {principle.meta}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-end justify-between gap-6">
          <div className="flex gap-6 font-mono text-[8px] uppercase tracking-[0.22em] text-background/40">
            <span>Local-first</span>
            <span>Auditable</span>
            <span>BYOK</span>
          </div>
          <BrandSeal />
        </div>
      </aside>

      {/* Access panel */}
      <section className="relative flex min-h-screen flex-col">
        <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-8 lg:px-10">
          <div className="flex items-center gap-3 lg:hidden">
            <span className="font-display text-2xl leading-none tracking-[-0.03em]">Metis</span>
            <span className="h-1.5 w-1.5 bg-primary" aria-hidden />
          </div>
          <div className="hidden items-center gap-3 lg:flex">
            <span className="h-1 w-1 bg-primary" aria-hidden />
            <span className="eyebrow">Workspace access</span>
            <span className="h-px w-8 bg-border" aria-hidden />
            <span className="font-mono text-2xs tracking-[0.16em] text-secondary">001</span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="flex h-9 w-9 items-center justify-center border border-border text-secondary transition-colors hover:border-foreground/40 hover:text-foreground"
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
            <div className="flex items-center gap-3">
              <span className="font-mono text-2xs tracking-[0.16em] text-primary">{meta.index}</span>
              <span className="h-px w-8 bg-border" aria-hidden />
              <span className="eyebrow">{meta.label}</span>
            </div>

            <h1 className="mt-6 font-display text-[2.9rem] leading-[0.92] tracking-[-0.035em] text-foreground sm:text-[3.25rem]">
              {meta.title}
            </h1>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-secondary">{meta.copy}</p>

            {error && (
              <div
                role="alert"
                className="mt-7 border-l-2 border-primary bg-primary/[0.06] px-4 py-3 text-sm leading-relaxed text-foreground"
              >
                {error}
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="mt-7 border-l-2 border-accent bg-accent/[0.07] px-4 py-3 text-sm leading-relaxed text-foreground"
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
                    disabled={busy}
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
                    disabled={busy}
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
                    disabled={loading}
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
                    disabled={loading || !resetToken}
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
              <div className="mt-9 border-t border-border pt-6">
                <div className="flex items-center justify-between gap-4">
                  <span className="eyebrow">No account needed</span>
                  <span className="font-mono text-[8px] uppercase tracking-[0.18em] text-secondary/60">
                    Try the demo
                  </span>
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-label="Demo workspace"
                    className="group flex flex-col gap-2 border border-border bg-surface/40 p-4 text-left transition-colors hover:border-foreground/50 hover:bg-surface disabled:opacity-40"
                    disabled={busy}
                    onClick={() => handleDemo("guest")}
                  >
                    <span className="flex w-full items-center justify-between font-mono text-2xs uppercase tracking-[0.14em] text-foreground">
                      Demo workspace
                      {demoLoading === "guest" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5 text-secondary transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
                      )}
                    </span>
                    <span className="text-[11px] leading-relaxed text-secondary">
                      Five seeded projects with completed reviews.
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Hackathon demo"
                    className="group flex flex-col gap-2 border border-border bg-surface/40 p-4 text-left transition-colors hover:border-foreground/50 hover:bg-surface disabled:opacity-40"
                    disabled={busy}
                    onClick={() => handleDemo("hackathon")}
                  >
                    <span className="flex w-full items-center justify-between font-mono text-2xs uppercase tracking-[0.14em] text-foreground">
                      Hackathon demo
                      {demoLoading === "hackathon" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5 text-secondary transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
                      )}
                    </span>
                    <span className="text-[11px] leading-relaxed text-secondary">
                      A fresh run, streamed end to end.
                    </span>
                  </button>
                </div>
                <p className="mt-4 font-mono text-[8px] leading-relaxed uppercase tracking-[0.12em] text-secondary/60">
                  Local credentials · guest@metis.local / metis-guest
                </p>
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
      <span className="flex h-8 w-8 items-center justify-center border border-background/30 bg-primary font-mono text-[10px] font-semibold text-primary-foreground">
        M
      </span>
    </div>
  );
}
