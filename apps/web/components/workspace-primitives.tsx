import { cn } from "@/lib/utils";
import type { WorkflowRun } from "@/lib/api/workflows";

export function getOutput(run: WorkflowRun | undefined, agentName: string): any {
  return run?.agent_outputs?.find((output) => output.agent_name === agentName)?.json_output ?? null;
}

export function asArray<T = any>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function Card({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("overflow-hidden rounded-2xl border border-border bg-surface shadow-card", className)}>
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div>
          <h2 className="font-display text-[21px] leading-tight tracking-[-0.015em] text-foreground">
            {title}
          </h2>
          {description && <p className="mt-1 text-[12px] leading-relaxed text-secondary">{description}</p>}
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-16 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 font-mono text-[10px] font-medium text-primary">
        00
      </span>
      <h3 className="mt-4 font-display text-2xl leading-tight text-foreground">{title}</h3>
      <p className="mt-2 max-w-md text-[13px] leading-relaxed text-secondary">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function StringList({ items, emptyLabel = "None recorded." }: { items: unknown; emptyLabel?: string }) {
  const list = asArray<string>(items);
  if (!list.length) return <p className="text-sm text-secondary">{emptyLabel}</p>;
  return (
    <ul className="space-y-2">
      {list.map((item, index) => (
        <li key={`${index}-${String(item).slice(0, 24)}`} className="flex gap-3 text-[13px] leading-relaxed text-foreground/85">
          <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary/80" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3.5 shadow-xs">
      <p className="text-[10px] font-medium text-secondary">{label}</p>
      <p className="mt-1.5 font-display text-xl leading-tight text-foreground">{value}</p>
    </div>
  );
}

export function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-xs text-secondary">{label}</dt>
      <dd className="truncate text-right text-sm font-medium text-foreground">{value}</dd>
    </div>
  );
}
