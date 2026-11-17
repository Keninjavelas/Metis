'use client';

import { useState, useRef, useEffect } from 'react';
import { Rocket, Server, Cloud, Database, Box, Terminal, ExternalLink, ChevronDown, FlaskConical } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui';
import { authenticatedFetch, fetchClient } from '@/lib/api/client';

const REAL_TERRAFORM_TARGETS = new Set(['aws', 'azure', 'gcp']);

const CLOUD_PROVIDERS = [
  { value: 'aws', label: 'Amazon Web Services (real Terraform)', icon: Cloud },
  { value: 'azure', label: 'Microsoft Azure (real Terraform)', icon: Server },
  { value: 'gcp', label: 'Google Cloud Platform (real Terraform)', icon: Database },
  { value: 'kubernetes', label: 'Kubernetes Cluster (GitOps & dry-run)', icon: Box },
  { value: 'local', label: 'Local Docker Compose (verified)', icon: Terminal },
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
  const [rollingBack, setRollingBack] = useState(false);

  const handleGenerateRollback = async () => {
    setRollingBack(true);
    try {
      const plan = await fetchClient(`/projects/${projectId}/rollback`, { method: 'POST' });
      setDeployLog((prev) => [
        ...prev,
        {
          message: `↩️ Rollback manifest synthesized (state hash ${plan.state_hash}, added to destroy: ${(plan.added_resources || []).length}).`,
        },
        { message: String(plan.rollback_sh || '').trim() },
      ]);
    } catch (err: any) {
      setDeployLog((prev) => [...prev, { message: `❌ Rollback generation failed: ${err?.message || err}` }]);
    } finally {
      setRollingBack(false);
    }
  };

  return (
    <div data-testid="deploy-panel" className="space-y-6 rounded-2xl border border-border bg-surface p-5 shadow-card">
      <div className="flex items-center gap-3 border-b border-border pb-4">
        <span className="rounded-lg bg-primary/10 p-1.5 text-primary">
          <Rocket className="h-4 w-4" />
        </span>
        <div>
          <h3 className="font-display text-xl leading-none text-foreground">Universal Launchpad</h3>
          <p className="mt-1 text-xs text-secondary">Ship the generated plan to your stack.</p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <label className="text-xs font-medium text-secondary">Target environment</label>
          <div className="relative">
            <select 
              data-testid="deploy-target"
              value={targetCloud} 
              onChange={(e) => setTargetCloud(e.target.value)}
              disabled={isDeploying}
              className="w-full appearance-none rounded-xl border border-border bg-background px-3.5 py-2.5 pr-10 text-sm text-foreground outline-none transition-colors focus:border-primary/50 focus:ring-2 focus:ring-primary/15 disabled:opacity-50"
            >
              {CLOUD_PROVIDERS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
            <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-secondary/60 pointer-events-none" />
          </div>
          {targetCloud === 'simulation' && (
            <p className="text-xs leading-relaxed text-amber-400">
              Only AWS, Azure, and GCP run real Terraform. This target replays a clearly-labelled simulation and creates no cloud resources.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {!hasSuccessUrl ? (
            <Button 
              data-testid="deploy-button"
              onClick={handleDeploy}
              disabled={isDeploying}
              className="h-12 w-full gap-2"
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
              className="h-12 w-full gap-2"
            >
              <ExternalLink className="h-4 w-4" />
              {wasSimulated ? 'View Simulation Result' : 'View Deployment Summary'}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={rollingBack}
            onClick={handleGenerateRollback}
            className="w-full"
          >
            {rollingBack ? 'Synthesizing Rollback...' : 'Generate / Preview Rollback Script'}
          </Button>
        </div>
      </div>

      {deployLog.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-xl border border-white/10 bg-[#0d0c0b] font-mono text-xs text-[#ece5da]">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#ff8a76]">Deployment logs</span>
            <div className={cn("h-1.5 w-1.5", isDeploying ? "animate-pulse bg-[#ff5e46]" : "bg-[#8fb8a6]")} />
          </div>
          <div className="h-48 overflow-y-auto p-4 space-y-2 custom-scrollbar">
            {deployLog.map((log, i) => (
              <div key={i} className={cn(
                "flex items-start gap-2 leading-relaxed break-words",
                log.isSuccess ? "font-bold text-[#8fb8a6]" : "text-[#ece5da]/70"
              )}>
                <span className="select-none text-[#6f675c]">❯</span>
                <span className={cn(log.message.includes('Error') || log.message.includes('❌') ? "text-[#ff5e46]" : "")}>
                  {log.message}
                </span>
              </div>
            ))}
            {isDeploying && (
              <div className="flex items-center gap-2 text-[#ff5e46] animate-pulse">
                <span className="select-none text-[#6f675c]">❯</span>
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
