"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { 
  Building2,
  ShieldCheck,
  Zap,
  ArrowRight,
  Loader2
} from "lucide-react";
import { Button, Input, Badge } from "@/components/ui";
import { motion } from "framer-motion";
import { useTheme } from "@/lib/theme-context";
import { fetchClient } from "@/lib/api/client";

export default function LoginPage() {
  const router = useRouter();
  const { user, login, signup } = useTheme();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hackathonMode, setHackathonMode] = useState(false);

  // Redirect if already logged in
  if (user) {
    router.push("/");
    return null;
  }

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      if (hackathonMode) {
        const seeded = await fetchClient("/api/hackathon/seed", { method: "POST" });
        localStorage.setItem("metis_hackathon_mode", "true");
        router.push(`/projects/${seeded.project_id}?run=${seeded.run_id}&hackathon=1`);
      } else {
        localStorage.removeItem("metis_hackathon_mode");
        router.push("/");
      }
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
      await signup(email, fullName, password);
      router.push("/");
    } catch (err: any) {
      setError(err.message || "Signup failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-background overflow-hidden">
      {/* Left Side: Brand Visual Anchor */}
      <div className="hidden lg:flex lg:w-3/5 bg-primary p-24 flex-col justify-between text-white relative">
        <div className="relative z-10 space-y-24">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 backdrop-blur-xl border border-white/20 shadow-2xl">
              <Building2 className="h-7 w-7 text-white" />
            </div>
            <span className="text-3xl font-black tracking-tighter uppercase italic">METIS</span>
          </div>
          
          <div className="space-y-8 max-w-2xl">
            <h1 className="text-[5.5rem] font-black leading-[0.85] tracking-[-0.04em] uppercase">
              Build solutions, <br />
              <span className="text-white/40">not docs.</span>
            </h1>
            <p className="text-2xl text-white/80 font-medium leading-relaxed">
              The high-fidelity workspace for enterprise architects to design, validate, and ship complex systems with AI-native precision.
            </p>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-12 border-t border-white/10 pt-16">
          <FeatureItem icon={Zap} title="AI-Native Design" desc="Transform requirements into validated architecture in minutes." />
          <FeatureItem icon={ShieldCheck} title="Compliance Guardrails" desc="Auto-map solutions to SOC2, HIPAA, and PCI-DSS frameworks." />
        </div>

        {/* Abstract Background Elements */ }
        <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 w-[1000px] h-[1000px] bg-white/10 rounded-full blur-[140px] opacity-20 pointer-events-none" />
        <div className="absolute bottom-0 left-0 translate-y-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-primary-dark rounded-full blur-[120px] opacity-30 pointer-events-none" />
      </div>

      {/* Right Side: Authentication Flow */}
      <div className="w-full lg:w-2/5 flex items-center justify-center p-12 relative">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(37,99,235,0.03)_0%,transparent_70%)] pointer-events-none" />
        
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-[440px] space-y-12 relative z-10"
        >
          <div className="space-y-4">
            <Badge tone="primary" className="px-4 py-1.5 rounded-full text-[10px] font-black tracking-[0.3em] uppercase">Enterprise Portal</Badge>
            <h2 className="text-4xl font-black tracking-tight text-foreground">
              {mode === "login" ? "Welcome Back" : "Create Account"}
            </h2>
            <p className="text-lg text-secondary font-medium leading-relaxed">
              {mode === "login" 
                ? "Enter your credentials to access the Metis Workspace." 
                : "Create your organization workspace to get started."}
            </p>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 text-sm font-medium">
              {error}
            </div>
          )}

          <div className="space-y-8">
            <div className="space-y-4">
              <Button 
                variant="outline" 
                size="xl" 
                className="w-full rounded-2xl h-14 font-bold border-border/40 hover:bg-secondary/5 flex items-center justify-center gap-3 text-foreground"
                onClick={() => window.location.href = "http://localhost:8000/api/v1/auth/oauth/google/login"}
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  <path d="M1 1h22v22H1z" fill="none"/>
                </svg>
                Continue with Google
              </Button>
              <Button 
                variant="outline" 
                size="xl" 
                className="w-full rounded-2xl h-14 font-bold border-border/40 hover:bg-secondary/5 flex items-center justify-center gap-3 text-foreground"
                onClick={() => window.location.href = "http://localhost:8000/api/v1/auth/oauth/github/login"}
              >
                <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path fillRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" clipRule="evenodd" />
                </svg>
                Continue with GitHub
              </Button>
            </div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-border/40" />
              </div>
              <div className="relative flex justify-center text-[10px] font-black uppercase tracking-[0.2em]">
                <span className="bg-background px-4 text-secondary/40">Or continue with Email</span>
              </div>
            </div>

            {mode === "login" ? (
              <form onSubmit={handleLoginSubmit} className="space-y-6">
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Corporate Email</label>
                  <Input 
                    type="email" 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com" 
                    className="h-14 text-lg bg-secondary/5 border-transparent focus:bg-transparent focus:border-primary/20 rounded-2xl"
                    required
                  />
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Secure Password</label>
                  </div>
                  <Input 
                    type="password" 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••" 
                    className="h-14 text-lg bg-secondary/5 border-transparent focus:bg-transparent focus:border-primary/20 rounded-2xl"
                    required
                  />
                </div>
                <Button type="submit" size="xl" className="w-full rounded-[1.5rem] shadow-2xl shadow-primary/20 group" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      Continue to Workspace
                      <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleSignupSubmit} className="space-y-6">
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Full Name</label>
                  <Input 
                    type="text" 
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Jane Smith" 
                    className="h-14 text-lg bg-secondary/5 border-transparent focus:bg-transparent focus:border-primary/20 rounded-2xl"
                    required
                  />
                </div>
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Corporate Email</label>
                  <Input 
                    type="email" 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com" 
                    className="h-14 text-lg bg-secondary/5 border-transparent focus:bg-transparent focus:border-primary/20 rounded-2xl"
                    required
                  />
                </div>
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Password</label>
                  <Input 
                    type="password" 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 8 characters" 
                    className="h-14 text-lg bg-secondary/5 border-transparent focus:bg-transparent focus:border-primary/20 rounded-2xl"
                    required
                    minLength={8}
                  />
                </div>
                <Button type="submit" size="xl" className="w-full rounded-[1.5rem] shadow-2xl shadow-primary/20 group" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Creating workspace...
                    </>
                  ) : (
                    <>
                      Create Workspace
                      <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
                </Button>
              </form>
            )}

            <div className="relative pt-4">
              <div className="absolute inset-0 flex items-center pt-4">
                <div className="w-full border-t border-border/40" />
              </div>
              <div className="relative flex justify-center text-[10px] font-black uppercase tracking-[0.2em]">
                <span className="bg-background px-4 text-amber-500 font-bold flex items-center gap-1.5">
                  ⚡ Hackathon & Demo Mode
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-2xl border border-amber-500/20 bg-amber-500/5 px-4 py-3">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.2em] text-amber-500">Hackathon Mode</p>
                  <p className="text-xs text-secondary">Skip setup and jump into a pre-seeded FinTech architecture demo.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setHackathonMode((value) => !value)}
                  className={`relative h-7 w-12 rounded-full transition-all ${hackathonMode ? "bg-amber-500" : "bg-secondary/20"}`}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${hackathonMode ? "left-6" : "left-1"}`}
                  />
                </button>
              </div>

              <Button 
                variant="primary" 
                className="w-full rounded-2xl h-14 font-black text-sm bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white shadow-xl hover:opacity-95 flex items-center justify-center gap-2 uppercase tracking-wider"
                onClick={async () => {
                  try {
                    setHackathonMode(true);
                    await login("a", "a");
                    const seeded = await fetchClient("/api/hackathon/seed", { method: "POST" });
                    localStorage.setItem("metis_hackathon_mode", "true");
                    router.push(`/projects/${seeded.project_id}?run=${seeded.run_id}&hackathon=1`);
                  } catch (err) {
                    await signup("hackathon@metis.ai", "Hackathon Architect", "hackathon123");
                    const seeded = await fetchClient("/api/hackathon/seed", { method: "POST" });
                    localStorage.setItem("metis_hackathon_mode", "true");
                    router.push(`/projects/${seeded.project_id}?run=${seeded.run_id}&hackathon=1`);
                  }
                }}
              >
                <span>🚀 Enter Hackathon Mode (1-Click)</span>
                <ArrowRight className="h-4 w-4" />
              </Button>

              <div className="grid grid-cols-2 gap-3">
                <Button 
                  variant="outline" 
                  className="rounded-xl h-10 font-bold border-border/40 hover:bg-secondary/5 text-xs text-foreground"
                  onClick={() => {
                    setEmail("a");
                    setPassword("a");
                    setTimeout(() => document.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })), 100);
                  }}
                >
                  Test User: <span className="font-mono text-primary ml-1">a/a</span>
                </Button>
                <Button 
                  variant="outline" 
                  className="rounded-xl h-10 font-bold border-border/40 hover:bg-secondary/5 text-xs text-foreground"
                  onClick={() => {
                    setEmail("guest@metis.local");
                    setPassword("metis-guest");
                    setTimeout(() => document.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })), 100);
                  }}
                >
                  Demo Workspace
                </Button>
              </div>
            </div>
          </div>

          <div className="text-center">
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "signup" : "login");
                setError(null);
              }}
              className="text-sm font-bold text-secondary hover:text-foreground transition-colors"
            >
              {mode === "login"
                ? "Don't have an account? Create one"
                : "Already have an account? Sign in"}
            </button>
          </div>

          <footer className="pt-12 border-t border-border/40 space-y-6">
            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-secondary/40">
              <span>GDPR Compliant</span>
              <span>SOC2 Type II</span>
              <span>ISO 27001</span>
            </div>
          </footer>
        </motion.div>
      </div>
    </div>
  );
}

function FeatureItem({ icon: Icon, title, desc }: any) {
  return (
    <div className="space-y-4">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 border border-white/20">
        <Icon className="h-5 w-5 text-white" />
      </div>
      <div className="space-y-1">
        <h3 className="text-lg font-bold text-white">{title}</h3>
        <p className="text-sm text-white/60 font-medium leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}
