'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FileWarning,
  Search,
  ShieldCheck,
} from 'lucide-react';

import { Input } from '@/components/ui';
import { cn } from '@/lib/utils';

type Severity = 'critical' | 'high' | 'medium' | 'low' | 'unknown';

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  unknown: 0,
};

const SEVERITY_STYLE: Record<Severity, string> = {
  critical: 'border-primary/35 bg-primary/[0.08] text-primary',
  high: 'border-orange-600/35 bg-orange-500/[0.08] text-orange-700 dark:text-orange-400',
  medium: 'border-amber-600/30 bg-amber-500/[0.08] text-amber-700 dark:text-amber-400',
  low: 'border-accent/25 bg-accent/[0.08] text-accent',
  unknown: 'border-border bg-surface text-secondary',
};

function severityOf(value?: string): Severity {
  const normalized = (value || '').toLowerCase();
  if (normalized === 'critical' || normalized === 'high' || normalized === 'medium' || normalized === 'low') {
    return normalized;
  }
  return 'unknown';
}

function likelihoodRank(value?: string): number {
  const normalized = (value || '').toLowerCase();
  if (normalized === 'high' || normalized === 'likely') return 3;
  if (normalized === 'medium') return 2;
  if (normalized === 'low') return 1;
  return 0;
}

function SeverityPill({ severity }: { severity: Severity }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize',
        SEVERITY_STYLE[severity],
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {severity}
    </span>
  );
}

type RegisterMode = 'risks' | 'threats';
type SortKey = 'title' | 'severity' | 'likelihood' | 'meta';

type RegisterRow = {
  id: string;
  title: string;
  detail: string;
  severity: Severity;
  likelihood: string;
  meta: string;
  mapping: string[];
  control: string;
};

function toRows(mode: RegisterMode, risks: any[], threats: any[]): RegisterRow[] {
  if (mode === 'risks') {
    return risks.map((risk, index) => ({
      id: `risk-${index}`,
      title: risk.title || 'Untitled risk',
      detail: risk.impact || '',
      severity: severityOf(risk.severity),
      likelihood: risk.likelihood || '—',
      meta: risk.category || '—',
      mapping: [],
      control: risk.mitigation || '—',
    }));
  }
  return threats.map((threat, index) => ({
    id: `threat-${index}`,
    title: threat.title || 'Untitled threat',
    detail: threat.description || '',
    severity: severityOf(threat.severity),
    likelihood: threat.likelihood || '—',
    meta: threat.ownership || 'Unowned',
    mapping: Array.isArray(threat.mapping) ? threat.mapping : [],
    control: threat.mitigation_strategy || threat.detection_strategy || '—',
  }));
}

function SortHeader({
  label,
  active,
  direction,
  onClick,
  className,
}: {
  label: string;
  active: boolean;
  direction: 'asc' | 'desc';
  onClick: () => void;
  className?: string;
}) {
  return (
    <th
      scope="col"
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('px-3 py-2 text-left', className)}
    >
      <button
        type="button"
        onClick={onClick}
        className={cn(
          'inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors',
          active ? 'text-foreground' : 'text-secondary/70 hover:text-foreground',
        )}
      >
        {label}
        {active ? (
          direction === 'asc' ? (
            <ArrowUp className="h-3 w-3" />
          ) : (
            <ArrowDown className="h-3 w-3" />
          )
        ) : null}
      </button>
    </th>
  );
}

export function SecurityRegister({
  risks,
  threats,
}: {
  risks: any[];
  threats: any[];
}) {
  const [mode, setMode] = useState<RegisterMode>(risks.length > 0 ? 'risks' : 'threats');
  const [severityFilter, setSeverityFilter] = useState<Severity | 'all'>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({
    key: 'severity',
    direction: 'desc',
  });

  const rows = useMemo(() => toRows(mode, risks, threats), [mode, risks, threats]);
  const severityCounts = useMemo(() => {
    const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, unknown: 0 };
    rows.forEach((row) => {
      counts[row.severity] += 1;
    });
    return counts;
  }, [rows]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const visible = rows.filter((row) => {
      if (severityFilter !== 'all' && row.severity !== severityFilter) return false;
      if (!needle) return true;
      return [row.title, row.detail, row.meta, row.control, ...row.mapping]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
    const direction = sort.direction === 'asc' ? 1 : -1;
    return [...visible].sort((a, b) => {
      if (sort.key === 'severity') {
        return (SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]) * direction;
      }
      if (sort.key === 'likelihood') {
        return (likelihoodRank(a.likelihood) - likelihoodRank(b.likelihood)) * direction;
      }
      if (sort.key === 'meta') {
        return a.meta.localeCompare(b.meta) * direction;
      }
      return a.title.localeCompare(b.title) * direction;
    });
  }, [query, rows, severityFilter, sort]);

  const toggleSort = (key: SortKey) => {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === 'desc' ? 'asc' : 'desc' }
        : { key, direction: key === 'title' || key === 'meta' ? 'asc' : 'desc' },
    );
  };

  const clearFilters = () => {
    setSeverityFilter('all');
    setQuery('');
  };

  const controlsLabel = mode === 'risks' ? 'Mitigation' : 'Control';
  const metaLabel = mode === 'risks' ? 'Category' : 'Owner';

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-1">
          {(
            [
              ['risks', 'Risk register', risks.length],
              ['threats', 'Threat inventory', threats.length],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              aria-pressed={mode === key}
              className={cn(
                'rounded-md px-3 py-1.5 text-[11px] font-medium transition-colors',
                mode === key
                  ? 'bg-surface text-foreground shadow-xs'
                  : 'text-secondary hover:text-foreground',
              )}
            >
              {label}
              <span className="ml-1.5 font-mono text-[9px] text-secondary/60">{count}</span>
            </button>
          ))}
        </div>

        <div className="relative w-full lg:max-w-[260px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary/50" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${mode}`}
            aria-label={`Search ${mode}`}
            className="h-9 py-2 pl-9 pr-3 text-[12px]"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSeverityFilter('all')}
          className={cn(
            'rounded-full border px-2.5 py-1 text-[10px] font-medium transition-colors',
            severityFilter === 'all'
              ? 'border-foreground/25 bg-foreground text-background'
              : 'border-border bg-surface text-secondary hover:text-foreground',
          )}
        >
          All {rows.length}
        </button>
        {(['critical', 'high', 'medium', 'low'] as Severity[]).map((severity) =>
          severityCounts[severity] > 0 ? (
            <button
              key={severity}
              type="button"
              onClick={() =>
                setSeverityFilter((current) => (current === severity ? 'all' : severity))
              }
              aria-pressed={severityFilter === severity}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium capitalize transition-colors',
                severityFilter === severity
                  ? SEVERITY_STYLE[severity]
                  : 'border-border bg-surface text-secondary hover:text-foreground',
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
              {severity} {severityCounts[severity]}
            </button>
          ) : null,
        )}
        <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.1em] text-secondary/55">
          {filtered.length} of {rows.length} shown
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background px-6 py-10 text-center">
          <ShieldCheck className="h-5 w-5 text-secondary/50" />
          <p className="mt-2 text-sm font-medium text-foreground">Nothing matches those filters</p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-2 text-[11px] font-semibold text-primary hover:underline"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
            <table className="w-full border-collapse text-left">
              <thead className="border-b border-border bg-background/70">
                <tr>
                  <SortHeader
                    label={mode === 'risks' ? 'Risk' : 'Threat'}
                    active={sort.key === 'title'}
                    direction={sort.direction}
                    onClick={() => toggleSort('title')}
                    className="min-w-[240px]"
                  />
                  <SortHeader
                    label="Severity"
                    active={sort.key === 'severity'}
                    direction={sort.direction}
                    onClick={() => toggleSort('severity')}
                  />
                  <SortHeader
                    label="Likelihood"
                    active={sort.key === 'likelihood'}
                    direction={sort.direction}
                    onClick={() => toggleSort('likelihood')}
                  />
                  <SortHeader
                    label={metaLabel}
                    active={sort.key === 'meta'}
                    direction={sort.direction}
                    onClick={() => toggleSort('meta')}
                  />
                  <th scope="col" className="px-3 py-2 text-left font-mono text-[9px] uppercase tracking-[0.12em] text-secondary/70">
                    {controlsLabel}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((row) => (
                  <tr key={row.id} className="align-top transition-colors hover:bg-background/60">
                    <td className="px-3 py-3">
                      <p className="text-[12.5px] font-medium leading-snug text-foreground">{row.title}</p>
                      {row.detail && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-secondary">{row.detail}</p>
                      )}
                      {row.mapping.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {row.mapping.map((item) => (
                            <span
                              key={item}
                              className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-secondary"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <SeverityPill severity={row.severity} />
                    </td>
                    <td className="px-3 py-3 text-[11.5px] capitalize text-secondary">{row.likelihood}</td>
                    <td className="px-3 py-3 text-[11.5px] capitalize text-secondary">{row.meta}</td>
                    <td className="max-w-[240px] px-3 py-3 text-[11.5px] leading-relaxed text-secondary">
                      <span className="line-clamp-3">{row.control}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-2 md:hidden">
            {filtered.map((row) => (
              <div key={row.id} className="rounded-xl border border-border bg-background p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[12.5px] font-medium leading-snug text-foreground">{row.title}</p>
                  <SeverityPill severity={row.severity} />
                </div>
                {row.detail && <p className="mt-1 text-[11px] leading-relaxed text-secondary">{row.detail}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[9px] uppercase tracking-[0.08em] text-secondary/70">
                  <span className="capitalize">Likelihood {row.likelihood}</span>
                  <span aria-hidden>·</span>
                  <span className="capitalize">{row.meta}</span>
                </div>
                {row.mapping.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {row.mapping.map((item) => (
                      <span key={item} className="tag py-0.5 text-[9px]">
                        {item}
                      </span>
                    ))}
                  </div>
                )}
                <p className="mt-2 border-t border-border pt-2 text-[11px] leading-relaxed text-secondary">
                  <span className="font-medium text-foreground/80">{controlsLabel}:</span> {row.control}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

type CoverageStatus = 'healthy' | 'warning' | 'not_assessed' | 'no_evidence' | 'out_of_scope';

const COVERAGE_STYLE: Record<CoverageStatus, { label: string; pill: string; dot: string }> = {
  healthy: {
    label: 'Healthy',
    pill: 'border-accent/25 bg-accent/[0.08] text-accent',
    dot: 'bg-accent',
  },
  warning: {
    label: 'Gaps open',
    pill: 'border-amber-600/30 bg-amber-500/[0.08] text-amber-700 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
  not_assessed: {
    label: 'No controls',
    pill: 'border-primary/30 bg-primary/[0.06] text-primary',
    dot: 'bg-primary',
  },
  no_evidence: {
    label: 'No evidence',
    pill: 'border-border bg-surface text-secondary',
    dot: 'bg-secondary/50',
  },
  out_of_scope: {
    label: 'Out of scope',
    pill: 'border-border bg-background text-secondary/60',
    dot: 'bg-border',
  },
};

const CANONICAL_FRAMEWORKS = [
  { key: 'soc2', label: 'SOC 2', outputMatch: /soc\s*2|soc2/i, scopeMatch: /soc\s*2|soc2/i },
  { key: 'iso27001', label: 'ISO 27001', outputMatch: /iso\s*27001|iso27001|iso\/iec\s*27001/i, scopeMatch: /iso\s*27001|iso27001|iso\/iec/i },
  { key: 'hipaa', label: 'HIPAA', outputMatch: /hipaa/i, scopeMatch: /hipaa/i },
];

function coverageFor(frameworks: any[], scope: string[]): Array<{
  key: string;
  label: string;
  status: CoverageStatus;
  controls: number;
  gaps: number;
  evidenceName?: string;
}> {
  const scopeText = scope.join(' ');
  const mapped = CANONICAL_FRAMEWORKS.map((canonical) => {
    const evidence = frameworks.find((framework) => canonical.outputMatch.test(framework.name || ''));
    const inScope = canonical.scopeMatch.test(scopeText) || Boolean(evidence);
    if (!inScope) {
      return { key: canonical.key, label: canonical.label, status: 'out_of_scope' as CoverageStatus, controls: 0, gaps: 0 };
    }
    if (!evidence) {
      return { key: canonical.key, label: canonical.label, status: 'no_evidence' as CoverageStatus, controls: 0, gaps: 0 };
    }
    const controls = Array.isArray(evidence.controls) ? evidence.controls.length : 0;
    const gaps = Array.isArray(evidence.gaps) ? evidence.gaps.length : 0;
    const status: CoverageStatus = controls === 0 ? 'not_assessed' : gaps > 0 ? 'warning' : 'healthy';
    return { key: canonical.key, label: canonical.label, status, controls, gaps, evidenceName: evidence.name };
  });

  const extras = frameworks
    .filter((framework) => !CANONICAL_FRAMEWORKS.some((canonical) => canonical.outputMatch.test(framework.name || '')))
    .map((framework, index) => {
      const controls = Array.isArray(framework.controls) ? framework.controls.length : 0;
      const gaps = Array.isArray(framework.gaps) ? framework.gaps.length : 0;
      return {
        key: `extra-${index}`,
        label: framework.name || 'Framework',
        status: (controls === 0 ? 'not_assessed' : gaps > 0 ? 'warning' : 'healthy') as CoverageStatus,
        controls,
        gaps,
        evidenceName: framework.name,
      };
    });

  return [...mapped, ...extras];
}

type FindingStatus = 'in_place' | 'gap';

function findingStatusStyle(status: FindingStatus): string {
  return status === 'in_place'
    ? 'border-accent/25 bg-accent/[0.08] text-accent'
    : 'border-amber-600/30 bg-amber-500/[0.08] text-amber-700 dark:text-amber-400';
}

export function ComplianceReport({
  frameworks,
  scope,
}: {
  frameworks: any[];
  scope: string[];
}) {
  const [statusFilter, setStatusFilter] = useState<FindingStatus | 'all'>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: 'framework' | 'item' | 'status'; direction: 'asc' | 'desc' }>({
    key: 'framework',
    direction: 'asc',
  });

  const coverage = useMemo(() => coverageFor(frameworks, scope), [frameworks, scope]);
  const findings = useMemo(
    () =>
      frameworks.flatMap((framework) => {
        const controls = Array.isArray(framework.controls) ? framework.controls : [];
        const gaps = Array.isArray(framework.gaps) ? framework.gaps : [];
        return [
          ...controls.map((item: string, index: number) => ({
            id: `${framework.name}-control-${index}`,
            framework: framework.name || 'Framework',
            item,
            status: 'in_place' as FindingStatus,
          })),
          ...gaps.map((item: string, index: number) => ({
            id: `${framework.name}-gap-${index}`,
            framework: framework.name || 'Framework',
            item,
            status: 'gap' as FindingStatus,
          })),
        ];
      }),
    [frameworks],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const visible = findings.filter((finding) => {
      if (statusFilter !== 'all' && finding.status !== statusFilter) return false;
      return !needle || `${finding.framework} ${finding.item}`.toLowerCase().includes(needle);
    });
    const direction = sort.direction === 'asc' ? 1 : -1;
    return [...visible].sort((a, b) => {
      if (sort.key === 'item') return a.item.localeCompare(b.item) * direction;
      if (sort.key === 'status') return a.status.localeCompare(b.status) * direction;
      return a.framework.localeCompare(b.framework) * direction;
    });
  }, [findings, query, sort, statusFilter]);

  const toggleSort = (key: 'framework' | 'item' | 'status') => {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' },
    );
  };

  const gaps = findings.filter((finding) => finding.status === 'gap').length;
  const inPlace = findings.length - gaps;

  return (
    <div className="space-y-5">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {coverage.map((framework) => {
          const style = COVERAGE_STYLE[framework.status];
          return (
            <div key={framework.key} className="rounded-xl border border-border bg-background px-3.5 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-[12px] font-medium text-foreground">{framework.label}</p>
                <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-semibold', style.pill)}>
                  <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} aria-hidden />
                  {style.label}
                </span>
              </div>
              <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.08em] text-secondary/60">
                {framework.status === 'out_of_scope'
                  ? 'Not requested'
                  : framework.status === 'no_evidence'
                    ? 'Awaiting assessment'
                    : `${framework.controls} controls · ${framework.gaps} gaps`}
              </p>
              {framework.evidenceName && framework.evidenceName !== framework.label && (
                <p className="mt-0.5 truncate text-[10px] text-secondary/60">{framework.evidenceName}</p>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-border bg-surface">
        <div className="flex flex-col gap-3 border-b border-border px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[12.5px] font-medium text-foreground">Control evidence</p>
            <p className="text-[11px] text-secondary">
              {inPlace} controls in place · {gaps} open gaps · generated assessment, not an audit attestation
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-1">
              {(
                [
                  ['all', 'All'],
                  ['in_place', 'In place'],
                  ['gap', 'Gaps'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setStatusFilter(value)}
                  aria-pressed={statusFilter === value}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-[10px] font-medium transition-colors',
                    statusFilter === value
                      ? 'bg-surface text-foreground shadow-xs'
                      : 'text-secondary hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary/50" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search controls"
                aria-label="Search compliance controls"
                className="h-9 py-2 pl-9 pr-3 text-[12px]"
              />
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
            <FileWarning className="h-5 w-5 text-secondary/50" />
            <p className="mt-2 text-sm font-medium text-foreground">No controls match</p>
            <p className="mt-1 text-[11px] text-secondary">Clear the filters to see the full assessment.</p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-border bg-background/70">
                  <tr>
                    <SortHeader
                      label="Framework"
                      active={sort.key === 'framework'}
                      direction={sort.direction}
                      onClick={() => toggleSort('framework')}
                    />
                    <SortHeader
                      label="Control or gap"
                      active={sort.key === 'item'}
                      direction={sort.direction}
                      onClick={() => toggleSort('item')}
                      className="w-full"
                    />
                    <SortHeader
                      label="Status"
                      active={sort.key === 'status'}
                      direction={sort.direction}
                      onClick={() => toggleSort('status')}
                    />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((finding) => (
                    <tr key={finding.id} className="transition-colors hover:bg-background/60">
                      <td className="whitespace-nowrap px-3 py-2.5 text-[11.5px] font-medium text-foreground/85">
                        {finding.framework}
                      </td>
                      <td className="px-3 py-2.5 text-[11.5px] leading-relaxed text-secondary">{finding.item}</td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold',
                            findingStatusStyle(finding.status),
                          )}
                        >
                          {finding.status === 'in_place' ? (
                            <CheckCircle2 className="h-2.5 w-2.5" />
                          ) : (
                            <AlertTriangle className="h-2.5 w-2.5" />
                          )}
                          {finding.status === 'in_place' ? 'In place' : 'Gap'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-2 p-3 md:hidden">
              {filtered.map((finding) => (
                <div key={finding.id} className="rounded-lg border border-border bg-background p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11.5px] leading-relaxed text-foreground">{finding.item}</p>
                    <span
                      className={cn(
                        'shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold',
                        findingStatusStyle(finding.status),
                      )}
                    >
                      {finding.status === 'in_place' ? 'In place' : 'Gap'}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.08em] text-secondary/60">
                    {finding.framework}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {frameworks.some((framework) => Array.isArray(framework.recommendations) && framework.recommendations.length > 0) && (
        <div className="grid gap-3 lg:grid-cols-2">
          {frameworks.map((framework, index) => {
            const recommendations = Array.isArray(framework.recommendations) ? framework.recommendations : [];
            if (recommendations.length === 0) return null;
            return (
              <div key={`${framework.name}-recommendations-${index}`} className="rounded-xl border border-border bg-surface p-4">
                <p className="eyebrow">{framework.name} · Recommendations</p>
                <ul className="mt-2 space-y-1.5">
                  {recommendations.map((item: string, itemIndex: number) => (
                    <li key={`${item}-${itemIndex}`} className="flex gap-2 text-[11.5px] leading-relaxed text-secondary">
                      <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-primary/70" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
