'use client';

import { useState, useRef, useEffect } from 'react';
import { Rocket, Server, Cloud, Database, Box, Terminal, ExternalLink, ChevronDown, FlaskConical } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui';
import { authenticatedFetch } from '@/lib/api/client';

const CLOUD_PROVIDERS = [
  { value: 'aws', label: 'Amazon Web Services (real Terraform)', icon: Cloud },
  { value: 'azure', label: 'Microsoft Azure (simulated)', icon: Server },
  { value: 'gcp', label: 'Google Cloud Platform (simulated)', icon: Database },
  { value: 'kubernetes', label: 'Kubernetes Cluster (simulated)', icon: Box },
  { value: 'local', label: 'Local Docker Environment (simulated)', icon: Terminal },
  { value: 'simulation', label: 'Simulation Mode (no cloud calls)', icon: FlaskConical },
];

export function DeployPanel({ projectId, tfCode }: { projectId: string; tfCode?: string }) {
  const [targetCloud, setTargetCloud] = useState('aws');
  const [isDeploying, setIsDeploying] = useState(false);
  const [deployLog, setDeployLog] = useState<{message: string, isSuccess?: boolean, url?: string, simulated?: boolean}[]>([]);
  const logEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom of logs
  useEffect(() => {
    if (logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [deployLog]);

  const handleDeploy = async () => {
    setIsDeploying(true);
    setDeployLog([{ message: `🚀 Initiating deployment to ${targetCloud.toUpperCase()}...` }]);

    try {
      const response = await authenticatedFetch('/deploy/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: projectId,
          target_cloud: targetCloud,
        }),
      });

      if (!response.ok) {
        throw new Error(`Deployment request failed (${response.status})`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) throw new Error('No response body');

      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        
        // Process complete SSE events
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || ''; // Keep the incomplete chunk in the buffer

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              setDeployLog(prev => [...prev, {
                message: data.message ?? data.content ?? 'Deployment update received.',
                isSuccess: !!data.url || data.type === 'complete',
                url: data.url,
                simulated: !!data.simulated,
              }]);
            } catch (e) {
              console.error('Failed to parse SSE line:', line);
            }
          }
        }
      }
    } catch (error) {
      setDeployLog(prev => [...prev, { message: `❌ Deployment failed: ${error}` }]);
    } finally {
      setIsDeploying(false);
    }
  };

  const hasSuccessUrl = deployLog.find(log => log.url)?.url;
  const wasSimulated = deployLog.some(log => log.simulated);

  return (
    <div data-testid="deploy-panel" className="panel p-6 space-y-6 bg-white dark:bg-white/[0.02]">
      <div className="flex items-center gap-3 border-b border-border/40 pb-4">
        <Rocket className="h-5 w-5 text-primary" />
        <h3 className="text-sm font-black uppercase tracking-widest">Universal Launchpad</h3>
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <label className="text-[10px] font-black uppercase tracking-[0.2em] text-secondary/60">Target Environment</label>
          <div className="relative">
            <select 
              data-testid="deploy-target"
              value={targetCloud} 
              onChange={(e) => setTargetCloud(e.target.value)}
              disabled={isDeploying}
              className="w-full appearance-none bg-secondary/5 border border-border/40 rounded-xl px-4 py-3 text-sm font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
            >
              {CLOUD_PROVIDERS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 h-4 w-4 text-secondary/60 pointer-events-none" />
          </div>
          {targetCloud !== 'aws' && (
            <p className="text-[11px] leading-relaxed text-amber-600 dark:text-amber-400">
              Only AWS runs real Terraform. This target replays a clearly-labelled simulation and creates no cloud resources.
            </p>
          )}
        </div>

        {!hasSuccessUrl ? (
          <Button 
            data-testid="deploy-button"
            onClick={handleDeploy}
            disabled={isDeploying}
            className={cn(
              "w-full rounded-xl gap-3 font-black uppercase tracking-widest text-xs h-14 transition-all",
              isDeploying 
                ? "bg-secondary/10 text-secondary border-border/40" 
                : "bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-xl hover:scale-[1.02] active:scale-[0.98]"
            )}
          >
            {isDeploying ? (
              <>
                <Terminal className="h-4 w-4 animate-pulse" />
                Deploying...
              </>
            ) : (
              <>
                <Rocket className="h-4 w-4" />
                Launch to {CLOUD_PROVIDERS.find(p => p.value === targetCloud)?.label}
              </>
            )}
          </Button>
        ) : (
          <Button 
            data-testid="deploy-result-button"
            onClick={() => window.open(hasSuccessUrl, '_blank')}
            className="w-full rounded-xl gap-3 font-black uppercase tracking-widest text-xs h-14 bg-gradient-to-r from-green-500 to-emerald-600 text-white shadow-xl hover:scale-[1.02] transition-all"
          >
            <ExternalLink className="h-4 w-4" />
            {wasSimulated ? 'View Simulation Result' : 'View Deployment Summary'}
          </Button>
        )}
      </div>

      {deployLog.length > 0 && (
        <div className="mt-4 rounded-xl border border-primary/20 bg-black/95 shadow-inner overflow-hidden font-mono text-[11px]">
          <div className="bg-primary/10 px-4 py-2 border-b border-primary/20 flex items-center justify-between">
            <span className="text-primary font-bold uppercase tracking-widest">Deployment Logs</span>
            <div className={cn("h-2 w-2 rounded-full", isDeploying ? "bg-primary animate-pulse" : "bg-green-500")} />
          </div>
          <div className="h-48 overflow-y-auto p-4 space-y-2 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-primary/20">
            {deployLog.map((log, i) => (
              <div key={i} className={cn(
                "flex items-start gap-2 leading-relaxed break-words",
                log.isSuccess ? "text-green-400 font-bold" : "text-gray-300"
              )}>
                <span className="text-gray-600 select-none opacity-50">❯</span>
                <span className={cn(log.message.includes('Error') || log.message.includes('❌') ? "text-red-400" : "")}>
                  {log.message}
                </span>
              </div>
            ))}
            {isDeploying && (
              <div className="flex items-center gap-2 text-primary animate-pulse">
                <span className="text-gray-600 select-none">❯</span>
                <span>█</span>
              </div>
            )}
            <div ref={logEndRef} className="h-2" />
          </div>
        </div>
      )}
    </div>
  );
}
