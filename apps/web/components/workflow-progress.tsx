'use client';

import { AlertCircle, Check, Loader2 } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { WorkflowRun } from '@/lib/api/workflows';

type StageKey =
  | 'requirements'
  | 'patterns'
  | 'architecture'
  | 'cost'
  | 'threats'
  | 'decisions'
  | 'risks'
  | 'compliance'
  | 'delivery';

type StageState = 'complete' | 'running' | 'queued' | 'error' | 'idle';

interface Stage {
  key: StageKey;
  label: string;
  shortLabel: string;
  agents: string[];
  tab: string;
}

const STAGES: Stage[] = [
  { key: 'requirements', label: 'Requirements', shortLabel: 'Reqs', agents: ['requirements'], tab: 'requirements' },
  { key: 'patterns', label: 'Patterns', shortLabel: 'Patterns', agents: ['pattern_selection'], tab: 'patterns' },
  { key: 'architecture', label: 'Architecture', shortLabel: 'Arch', agents: ['architecture', 'review', 'alternatives'], tab: 'architecture' },
  { key: 'cost', label: 'Cost model', shortLabel: 'Cost', agents: ['cost_modeling'], tab: 'cost' },
  { key: 'threats', label: 'Threat model', shortLabel: 'Threats', agents: ['threat_modeling'], tab: 'risks' },
  { key: 'decisions', label: 'Decisions', shortLabel: 'ADRs', agents: ['adrs'], tab: 'decisions' },
  { key: 'risks', label: 'Risk register', shortLabel: 'Risks', agents: ['risks'], tab: 'risks' },
  { key: 'compliance', label: 'Compliance', shortLabel: 'Comply', agents: ['compliance'], tab: 'compliance' },
  { key: 'delivery', label: 'Delivery', shortLabel: 'Delivery', agents: ['delivery'], tab: 'artifacts' },
];

const STAGE_BY_AGENT: Record<string, StageKey> = {
  requirements: 'requirements',
  pattern_selection: 'patterns',
  architecture: 'architecture',
  review: 'architecture',
  alternatives: 'architecture',
  cost_modeling: 'cost',
  threat_modeling: 'threats',
  adrs: 'decisions',
  risks: 'risks',
  compliance: 'compliance',
  delivery: 'delivery',
};

const LIFE_STAGE_BY_TAB: Record<string, StageKey> = {
  requirements: 'requirements',
  patterns: 'patterns',
  architecture: 'architecture',
  cost: 'cost',
  decisions: 'decisions',
  risks: 'risks',
  compliance: 'compliance',
  artifacts: 'delivery',
};

function stageOutputPresent(run: WorkflowRun | undefined, stage: Stage): boolean {
  if (!run) return false;
  if (stage.key === 'threats') {
    return Boolean(run.threat_model?.threat_inventory?.length) ||
      Boolean(run.agent_outputs?.some((output) => output.agent_name === 'threat_modeling'));
  }
  if (stage.key === 'decisions') {
    return Boolean(run.adrs?.length) ||
      Boolean(run.agent_outputs?.some((output) => output.agent_name === 'adrs'));
  }
  return Boolean(run.agent_outputs?.some((output) => stage.agents.includes(output.agent_name)));
}

export interface WorkflowProgressProps {
  run?: WorkflowRun;
  activeTab: string;
  isRunning?: boolean;
  currentStage?: string | null;
  onSelectStage: (tab: string) => void;
  className?: string;
}

export function WorkflowProgress({
  run,
  activeTab,
  isRunning = false,
  currentStage,
  onSelectStage,
  className,
}: WorkflowProgressProps) {
  const runningKey = currentStage ? STAGE_BY_AGENT[currentStage] : undefined;
  const runningIndex = runningKey ? STAGES.findIndex((stage) => stage.key === runningKey) : -1;
  const activeKey = LIFE_STAGE_BY_TAB[activeTab];
  const failed = run?.status === 'failed';

  const states: StageState[] = STAGES.map((stage, index) => {
    if (isRunning) {
      if (runningIndex === -1) return index === 0 ? 'running' : 'queued';
      if (index < runningIndex) return 'complete';
      if (index === runningIndex) return 'running';
      return 'queued';
    }
    if (failed) {
      return stageOutputPresent(run, stage) ? 'complete' : index === 0 ? 'error' : 'queued';
    }
    if (run) {
      return stageOutputPresent(run, stage) ? 'complete' : 'queued';
    }
    return 'idle';
  });

  const completed = states.filter((state) => state === 'complete').length;
  const progress = Math.round((completed / STAGES.length) * 100);

  return (
    <section
      aria-label="Solution engineering lifecycle"
      className={cn('rounded-xl border border-border bg-surface px-3 py-2.5 shadow-xs', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2">
          <p className="eyebrow">Lifecycle</p>
          {isRunning && (
            <span className="inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.1em] text-primary">
              <Loader2 className="h-2.5 w-2.5 animate-spin" />
              Running
            </span>
          )}
          {failed && !isRunning && (
            <span className="inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.1em] text-primary">
              <AlertCircle className="h-2.5 w-2.5" />
              Stopped
            </span>
          )}
        </div>
        <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-secondary">
          {completed}/{STAGES.length} stages
          {run?.status && !isRunning ? ` · ${run.status}` : ''}
        </p>
      </div>

      <ol className="-mx-1 mt-2 flex items-start gap-0 overflow-x-auto px-1 pb-1 custom-scrollbar">
        {STAGES.map((stage, index) => {
          const state = states[index];
          const stateLabel = state === 'idle' ? 'not started' : state;
          const isActive = activeKey === stage.key;
          return (
            <li key={stage.key} className="min-w-[68px] flex-1">
              <button
                type="button"
                onClick={() => onSelectStage(stage.tab)}
                aria-current={isActive ? 'step' : undefined}
                title={stage.label}
                className="group flex w-full flex-col text-left"
              >
                <span className="flex w-full items-center">
                  <span
                    className={cn(
                      'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border text-[8px] font-semibold transition-colors',
                      state === 'complete' && 'border-accent bg-accent text-background',
                      state === 'running' && 'animate-pulse border-primary bg-primary text-primary-foreground',
                      state === 'error' && 'border-primary bg-primary/[0.08] text-primary',
                      state === 'queued' && 'border-border bg-background text-secondary',
                      state === 'idle' && 'border-border bg-background text-secondary',
                    )}
                  >
                    {state === 'complete' ? (
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    ) : state === 'running' ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    ) : state === 'error' ? (
                      <AlertCircle className="h-2.5 w-2.5" />
                    ) : (
                      String(index + 1).padStart(2, '0')
                    )}
                  </span>
                  {index < STAGES.length - 1 && (
                    <span
                      aria-hidden
                      className={cn(
                        'mx-1 h-px flex-1',
                        state === 'complete' ? 'bg-accent/50' : 'bg-border',
                      )}
                    />
                  )}
                </span>
                <span
                  className={cn(
                    'mt-1.5 truncate pr-1 text-[10px] font-medium leading-tight transition-colors',
                    isActive
                      ? 'text-foreground'
                      : state === 'running'
                        ? 'text-primary'
                        : 'text-secondary group-hover:text-foreground',
                  )}
                >
                  <span className="sm:hidden">{stage.shortLabel}</span>
                  <span className="hidden sm:inline">{stage.label}</span>
                  <span className="sr-only">: {stateLabel}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-1 h-0.5 overflow-hidden rounded-full bg-border/70">
        <div
          className={cn('h-full rounded-full transition-[width] duration-500', failed ? 'bg-primary' : 'bg-accent')}
          style={{ width: `${failed ? Math.max(3, progress) : progress}%` }}
        />
      </div>
    </section>
  );
}

export function WorkspaceSkeleton({ activeStage }: { activeStage?: string | null }) {
  return (
    <div className="space-y-5" aria-live="polite" aria-busy="true">
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-2.5 w-24 animate-pulse rounded-full bg-border" />
            <div className="h-5 w-56 animate-pulse rounded bg-border/80" />
          </div>
          <div className="h-8 w-20 animate-pulse rounded-full bg-border/70" />
        </div>
        <div className="mt-5 space-y-2">
          <div className="h-2.5 w-full animate-pulse rounded-full bg-border/60" />
          <div className="h-2.5 w-[86%] animate-pulse rounded-full bg-border/60" />
          <div className="h-2.5 w-[68%] animate-pulse rounded-full bg-border/60" />
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="rounded-2xl border border-border bg-surface p-5 shadow-card">
            <div className="h-2.5 w-20 animate-pulse rounded-full bg-border" />
            <div className="mt-4 space-y-2.5">
              <div className="h-3 w-full animate-pulse rounded bg-border/70" />
              <div className="h-3 w-[82%] animate-pulse rounded bg-border/70" />
              <div className="h-3 w-[64%] animate-pulse rounded bg-border/70" />
            </div>
          </div>
        ))}
      </div>
      <p className="flex items-center gap-2 px-1 font-mono text-[9px] uppercase tracking-[0.12em] text-secondary">
        <Loader2 className="h-3 w-3 animate-spin" />
        {activeStage ? `Generating ${activeStage.replace(/_/g, ' ')}` : 'Preparing workspace'}
      </p>
    </div>
  );
}
