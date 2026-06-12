"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { 
  Building2,
  ChevronRight,
  CheckCircle2,
  ShieldCheck,
  Zap,
  Lock,
  Globe,
  ArrowRight
} from "lucide-react";
import { Button, Input, Badge } from "@/components/ui";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useTheme } from "@/lib/theme-context";

export default function LoginPage() {
  const router = useRouter();
  const { user, login } = useTheme();
  const [authStep, setAuthStep] = useState<"login" | "org">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [orgCode, setOrgCode] = useState("");

  // Redirect if already logged in
  if (user) {
    router.push("/");
    return null;
  }

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (email && password) setAuthStep("org");
  };

  const handleOrgAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (orgCode) {
      login(email, orgCode);
      router.push("/");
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

        {/* Abstract Background Elements (Arc/Stripe style) */}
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
              {authStep === "login" ? "Welcome Back" : "Organization Identity"}
            </h2>
            <p className="text-lg text-secondary font-medium leading-relaxed">
              {authStep === "login" 
                ? "Enter your credentials to access the Metis Workspace." 
                : "Enter your enterprise code to finalize secure session."}
            </p>
          </div>

          <div className="space-y-8">
            {authStep === "login" ? (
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
                <Button type="submit" size="xl" className="w-full rounded-[1.5rem] shadow-2xl shadow-primary/20 group">
                  Continue to Workspace
                  <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
                </Button>
              </form>
            ) : (
              <form onSubmit={handleOrgAuthSubmit} className="space-y-8">
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Organization Code</label>
                  <Input 
                    type="text" 
                    value={orgCode}
                    onChange={(e) => setOrgCode(e.target.value)}
                    placeholder="e.g., ACME-GLOBAL-2024" 
                    className="h-14 text-lg bg-secondary/5 border-transparent focus:bg-transparent focus:border-primary/20 rounded-2xl"
                    autoFocus
                    required
                  />
                  <p className="text-xs text-secondary/60 font-medium">This code is provided by your enterprise IT administrator.</p>
                </div>
                <div className="space-y-4">
                  <Button type="submit" size="xl" className="w-full rounded-[1.5rem] shadow-2xl shadow-primary/20 group">
                    Initialize Session
                    <Lock className="ml-2 h-5 w-5" />
                  </Button>
                  <button 
                    type="button"
                    onClick={() => setAuthStep("login")}
                    className="w-full text-sm font-bold text-secondary hover:text-foreground transition-colors py-2"
                  >
                    Use different account
                  </button>
                </div>
              </form>
            )}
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
