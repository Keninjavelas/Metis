import { Badge } from "@/components/ui";
import { BookOpen, Terminal, ShieldCheck } from "lucide-react";

export default function DocsPage() {
  return (
    <div className="flex-1 overflow-y-auto bg-background p-12 custom-scrollbar">
      <div className="max-w-6xl mx-auto space-y-12">
        <header className="space-y-4">
          <Badge tone="primary">Documentation</Badge>
          <h1 className="text-5xl font-black uppercase italic">Platform Documentation</h1>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-8 bg-white dark:bg-white/[0.02] border border-border/40 rounded-[2.5rem] space-y-6">
            <div className="h-12 w-12 bg-primary/10 text-primary rounded-2xl flex items-center justify-center">
              <BookOpen className="h-6 w-6" />
            </div>
            <h3 className="text-2xl font-black uppercase italic">Getting Started</h3>
            <p className="text-secondary text-sm">Learn how to create your first project, submit a business brief, and generate your first architecture review.</p>
          </div>

          <div className="p-8 bg-white dark:bg-white/[0.02] border border-border/40 rounded-[2.5rem] space-y-6">
            <div className="h-12 w-12 bg-blue-500/10 text-blue-500 rounded-2xl flex items-center justify-center">
              <Terminal className="h-6 w-6" />
            </div>
            <h3 className="text-2xl font-black uppercase italic">API Reference</h3>
            <p className="text-secondary text-sm">Automate your solution engineering with our REST API. Perfect for CI/CD integration.</p>
          </div>

          <div className="p-8 bg-white dark:bg-white/[0.02] border border-border/40 rounded-[2.5rem] space-y-6">
            <div className="h-12 w-12 bg-green-500/10 text-green-500 rounded-2xl flex items-center justify-center">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h3 className="text-2xl font-black uppercase italic">Security & Compliance</h3>
            <p className="text-secondary text-sm">Read our SOC2 report and learn how we isolate tenant data using physical boundary separation.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
