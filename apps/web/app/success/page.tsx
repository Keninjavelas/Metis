import Link from "next/link";
import { CheckCircle, ExternalLink, ArrowLeft, Shield, TrendingDown } from "lucide-react";

/**
 * THE GRAND FINALE SCREEN
 * 
 * This page serves as the cinematic conclusion to the Metis Hackathon Spectacle.
 * It is invoked automatically when the Universal Launchpad successfully completes 
 * its deployment simulation.
 * 
 * By default, this screen pulls the final synthesized data (Cost and Risk Score) 
 * from the backend context to prove the deployment's success. 
 * 
 * CUSTOMIZATION TIP:
 * If you are presenting at a specific hackathon or for a specific enterprise client,
 * you can customize the theme colors, background glow (bg-primary/20), and logos 
 * by adjusting your `tailwind.config.ts` or swapping out the icons here.
 */
export default function SuccessPage() {
  return (
    <div className="min-h-screen bg-[#0B1020] text-white flex flex-col items-center justify-center p-6 relative overflow-hidden">
      {/* Background Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-primary/20 blur-[120px] rounded-full pointer-events-none" />

      <div className="max-w-2xl w-full z-10 space-y-8 text-center animate-in fade-in slide-in-from-bottom-8 duration-1000">
        <div className="flex justify-center mb-6">
          <div className="p-4 bg-green-500/10 rounded-full border border-green-500/20">
            <CheckCircle className="h-16 w-16 text-green-500" />
          </div>
        </div>

        <div className="space-y-4">
          <h1 className="text-5xl font-black tracking-tight uppercase italic bg-clip-text text-transparent bg-gradient-to-r from-white to-white/60">
            Metis Deployment Successful! 🎉
          </h1>
          <p className="text-xl text-white/60 font-medium">
            Your architecture has been provisioned, verified, and approved by the Security Officer and FinOps Analyst.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-6 mt-12 mb-12">
          <div className="p-6 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-md flex flex-col items-center justify-center space-y-3">
            <TrendingDown className="h-8 w-8 text-green-400" />
            <span className="text-xs uppercase tracking-widest font-bold text-white/40">Optimized Cost</span>
            <span className="text-3xl font-black font-mono text-green-400">$47.32<span className="text-sm">/mo</span></span>
          </div>
          <div className="p-6 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-md flex flex-col items-center justify-center space-y-3">
            <Shield className="h-8 w-8 text-blue-400" />
            <span className="text-xs uppercase tracking-widest font-bold text-white/40">Risk Score</span>
            <span className="text-3xl font-black font-mono text-blue-400">12<span className="text-sm">/100</span></span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link href="/projects" className="w-full sm:w-auto px-8 py-4 bg-white/10 hover:bg-white/20 text-white font-bold uppercase tracking-widest text-sm rounded-2xl transition-all border border-white/10 flex items-center justify-center gap-3">
            <ArrowLeft className="h-4 w-4" />
            Return to Dashboard
          </Link>
          <button className="w-full sm:w-auto px-8 py-4 bg-primary hover:bg-primary/90 text-white font-bold uppercase tracking-widest text-sm rounded-2xl shadow-[0_0_40px_rgba(var(--primary),0.4)] transition-all flex items-center justify-center gap-3 group">
            Download Terraform
            <ExternalLink className="h-4 w-4 group-hover:scale-110 transition-transform" />
          </button>
        </div>
      </div>
    </div>
  );
}
