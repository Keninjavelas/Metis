"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Database, Loader2 } from "lucide-react";

import { Button } from "@/components/ui";
import { asArray, Card, EmptyState, Fact, getOutput, StringList } from "@/components/workspace-primitives";
import { fetchClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import type { WorkflowRun } from "@/lib/api/workflows";

const ArchitectureCanvasLoader = dynamic(
  () => import("@/components/ArchitectureCanvasLoader").then((mod) => mod.ArchitectureCanvasLoader),
  { ssr: false, loading: () => <LoadingPanel className="h-full" label="Loading service topology" /> }
);

const ArtifactCenter = dynamic(
  () => import("@/components/artifact-center").then((mod) => mod.ArtifactCenter),
  { ssr: false, loading: () => <LoadingPanel className="min-h-[320px]" label="Loading artifacts" /> }
);

const SecurityRegister = dynamic(
  () => import("@/components/security-register").then((mod) => mod.SecurityRegister),
  { ssr: false, loading: () => <LoadingPanel className="min-h-[180px]" label="Loading security register" /> }
);

const ComplianceReport = dynamic(
  () => import("@/components/security-register").then((mod) => mod.ComplianceReport),
  { ssr: false, loading: () => <LoadingPanel className="min-h-[180px]" label="Loading compliance report" /> }
);

export function WorkspaceTabView({
  activeTab,
  project,
  run,
  onExplain,
}: {
  activeTab: string;
  project: any;
  run: WorkflowRun;
  onExplain: (topic: string, prompt: string) => void;
}) {
  switch (activeTab) {
    case "requirements":
      return <RequirementsTab project={project} run={run} />;
    case "patterns":
      return <PatternsTab run={run} onExplain={onExplain} />;
    case "architecture":
      return <ArchitectureTab run={run} onExplain={onExplain} />;
    case "risks":
      return <RisksTab run={run} onExplain={onExplain} />;
    case "compliance":
      return <ComplianceTab project={project} run={run} onExplain={onExplain} />;
    case "cost":
      return <CostTab run={run} onExplain={onExplain} />;
    case "decisions":
      return <DecisionsTab run={run} onExplain={onExplain} />;
    case "artifacts":
      return <ArtifactCenter run={run} />;
    default:
      return null;
  }
}

function LoadingPanel({ className, label }: { className?: string; label: string }) {
  return (
    <div
      className={cn(
        "flex min-h-[160px] items-center justify-center rounded-xl border border-border bg-surface",
        className
      )}
      role="status"
    >
      <Loader2 className="h-5 w-5 animate-spin text-secondary" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

function RequirementsTab({ project, run }: { project: any; run: WorkflowRun }) {
  const requirements = getOutput(run, "requirements");
  if (!requirements) {
    return <EmptyState title="No requirements output" description="Re-run the pipeline to extract requirements from the project brief." />;
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Functional requirements">
          <StringList items={requirements.functional_requirements} />
        </Card>
        <Card title="Non-functional requirements">
          <StringList items={requirements.non_functional_requirements} />
        </Card>
        <Card title="Constraints">
          <StringList items={requirements.constraints} />
        </Card>
        <Card title="Assumptions">
          <StringList items={requirements.assumptions} />
        </Card>
      </div>
      <Card title="Stakeholders">
        <StringList items={requirements.stakeholders} />
      </Card>
      <Card title="Source brief" description={project.source_filename ? `Uploaded as ${project.source_filename}` : undefined}>
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/85">
          {project.source_text || "No source brief recorded."}
        </p>
      </Card>
    </div>
  );
}

function PatternsTab({ run, onExplain }: { run: WorkflowRun; onExplain: (topic: string, prompt: string) => void }) {
  const selection = getOutput(run, "pattern_selection");
  if (!selection) {
    return <EmptyState title="No patterns output" description="Re-run the pipeline to select architecture patterns for this project." />;
  }

  return (
    <div className="space-y-5">
      <Card
        title="Selected patterns"
        description={selection.reasoning}
        action={
          <Button size="sm" variant="ghost" onClick={() => onExplain("Pattern Selection", "Why were these patterns chosen?")}>
            Explain
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {asArray(selection.patterns).map((pattern, index) => (
            <div key={`${pattern.name}-${index}`} className="rounded-xl border border-border bg-surface-elevated p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-display text-lg leading-tight text-foreground">{pattern.name}</h3>
                <span className="font-mono text-[10px] text-secondary">
                  P{String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <p className="mt-2 text-[12.5px] leading-relaxed text-secondary">{pattern.description}</p>
              {asArray<string>(pattern.required_components).length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {asArray<string>(pattern.required_components).map((component) => (
                    <span key={component} className="tag">
                      {component}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
          {!asArray(selection.patterns).length && <p className="text-sm text-secondary">No patterns recorded.</p>}
        </div>
      </Card>
    </div>
  );
}

function ArchitectureTab({ run, onExplain }: { run: WorkflowRun; onExplain: (topic: string, prompt: string) => void }) {
  const architecture = getOutput(run, "architecture");
  const boardroom = getOutput(run, "boardroom_debate");
  const networkSim = getOutput(run, "network_simulation");
  const stateGraph = getOutput(run, "unified_state_graph");
  const [impactResult, setImpactResult] = useState<{ target: string; impacted_count: number; impacted_nodes: any[] } | null>(null);
  const [loadingImpact, setLoadingImpact] = useState(false);

  if (!architecture) {
    return <EmptyState title="No architecture output" description="Re-run the pipeline to generate the service topology." />;
  }

  const architectureArtifact = run.artifacts?.find((artifact) => artifact.file_name === "architecture.json");
  const boardroomResponses = (boardroom?.responses && typeof boardroom.responses === "object")
    ? Object.entries(boardroom.responses as Record<string, string>)
    : [];
  const boardroomConstraints = asArray<string>(boardroom?.synthesized_constraints);

  return (
    <div className="space-y-5">
      {boardroom && (
        <Card
          title="Virtual Boardroom Debate"
          description="Multi-persona critiques and Chairperson constraints persisted prior to topology generation."
          action={
            <Button size="sm" variant="ghost" onClick={() => onExplain("Boardroom Synthesis", "How did the boardroom constraints shape this topology?")}>
              Explain
            </Button>
          }
        >
          <div className="space-y-4">
            {boardroomResponses.length > 0 && (
              <div className="grid gap-3 lg:grid-cols-3">
                {boardroomResponses.map(([persona, statement]) => (
                  <div key={persona} className="rounded-xl border border-border bg-surface-elevated p-4">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
                      {persona}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-secondary">{statement}</p>
                  </div>
                ))}
              </div>
            )}
            {boardroom.chairperson_synthesis && (
              <div className="rounded-xl border-l-2 border-primary bg-primary/[0.06] p-4">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
                  Chairperson synthesis
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">
                  {boardroom.chairperson_synthesis}
                </p>
              </div>
            )}
            {boardroomConstraints.length > 0 && (
              <div>
                <h3 className="eyebrow mb-2.5">Enforced constraints</h3>
                <StringList items={boardroomConstraints} />
              </div>
            )}
          </div>
        </Card>
      )}

      {architectureArtifact && (
        <Card
          title="Service topology"
          description="Drag to rearrange, scroll to zoom, then export to PNG, SVG, PDF, or Draw.io."
        >
          <div className="h-[520px]">
            <ArchitectureCanvasLoader
              artifactId={architectureArtifact.id}
              projectId={run.project_id}
              readOnly={false}
            />
          </div>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Fact label="Deployment model" value={architecture.deployment_model || "—"} />
        <Fact label="Infrastructure" value={architecture.infrastructure_provider || "—"} />
        <Fact label="Scaling" value={architecture.scaling_strategy || "—"} />
      </div>

      {networkSim && (
        <Card
          title="Network Latency, SLA & SPOF Analysis"
          description={
            Array.isArray(networkSim.critical_path) && networkSim.critical_path.length > 0
              ? `Critical path: ${networkSim.critical_path.join(" → ")}`
              : "Directed-graph critical path latency estimation"
          }
        >
          <div className="grid gap-3 sm:grid-cols-4">
            <Fact label="P50 latency" value={networkSim.estimated_p50_latency_ms != null ? `${networkSim.estimated_p50_latency_ms} ms` : "—"} />
            <Fact label="P95 latency" value={networkSim.estimated_p95_latency_ms != null ? `${networkSim.estimated_p95_latency_ms} ms` : "—"} />
            <Fact label="P99 latency" value={networkSim.estimated_p99_latency_ms != null ? `${networkSim.estimated_p99_latency_ms} ms` : "—"} />
            <Fact label="Availability SLA" value={networkSim.estimated_availability_sla || "99.95%"} />
          </div>
          {asArray<string>(networkSim.warnings).length > 0 && (
            <div className="mt-4 border-t border-border pt-3">
              <StringList items={networkSim.warnings} />
            </div>
          )}
        </Card>
      )}

      {stateGraph && (
        <Card
          title="Unified State Graph Lineage"
          description="End-to-end provenance DAG linking requirements, ADRs, services, STRIDE risks, compliance controls, and Terraform resources."
          action={
            Array.isArray(stateGraph.nodes) && stateGraph.nodes.length > 0 ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={loadingImpact}
                onClick={async () => {
                  const firstSvc = stateGraph.nodes.find((n: any) => n.kind === "service") || stateGraph.nodes[0];
                  if (!firstSvc) return;
                  setLoadingImpact(true);
                  try {
                    const data = await fetchClient(`/projects/${run.project_id}/state-graph?impact_node=${encodeURIComponent(firstSvc.id)}`);
                    if (data?.impact_analysis) setImpactResult(data.impact_analysis);
                  } finally {
                    setLoadingImpact(false);
                  }
                }}
              >
                {loadingImpact ? "Tracing..." : "Run Impact Trace"}
              </Button>
            ) : null
          }
        >
          <div className="grid gap-3 sm:grid-cols-4">
            <Fact label="Total nodes" value={String(stateGraph.summary?.total_nodes ?? stateGraph.nodes?.length ?? 0)} />
            <Fact label="Lineage edges" value={String(stateGraph.summary?.total_edges ?? stateGraph.edges?.length ?? 0)} />
            <Fact label="Compliance controls" value={String(stateGraph.summary?.controls ?? 0)} />
            <Fact label="Terraform blocks" value={String(stateGraph.summary?.terraform_resources ?? 0)} />
          </div>
          {impactResult && (
            <p className="mt-3 rounded-xl border border-primary/25 bg-primary/[0.05] px-4 py-2.5 text-xs text-foreground">
              Impact for <span className="font-mono">{impactResult.target}</span>: {impactResult.impacted_count} connected requirement/control/resource nodes affected.
            </p>
          )}
        </Card>
      )}

      <Card
        title="Services"
        description="Responsibilities generated for this architecture."
        action={
          <Button size="sm" variant="ghost" onClick={() => onExplain("Architecture", "Explain this architecture")}>
            Explain
          </Button>
        }
      >
        <div className="divide-y divide-border">
          {asArray(architecture.services).map((service, index) => (
            <div key={`${service.name}-${index}`} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-4">
              <span className="w-40 shrink-0 font-mono text-2xs uppercase tracking-[0.1em] text-foreground">
                {service.name}
              </span>
              <span className="text-sm leading-relaxed text-secondary">{service.responsibility}</span>
            </div>
          ))}
          {!asArray(architecture.services).length && <p className="text-sm text-secondary">No services recorded.</p>}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Datastores">
          <div className="space-y-3">
            {asArray(architecture.datastores).map((store, index) => (
              <div key={`${store.name}-${index}`} className="flex items-start gap-3">
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                <div>
                  <p className="text-sm font-medium text-foreground">{store.name}</p>
                  <p className="text-sm text-secondary">{store.purpose}</p>
                </div>
              </div>
            ))}
            {!asArray(architecture.datastores).length && <p className="text-sm text-secondary">No datastores recorded.</p>}
          </div>
        </Card>

        <Card title="APIs">
          <div className="space-y-3">
            {asArray(architecture.apis).map((api, index) => (
              <div key={`${api.name}-${index}`} className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-foreground">{api.name}</p>
                  <p className="text-sm text-secondary">{api.description}</p>
                </div>
                <span className="tag shrink-0">{api.protocol || "HTTP"}</span>
              </div>
            ))}
            {!asArray(architecture.apis).length && <p className="text-sm text-secondary">No APIs recorded.</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}

function RisksTab({ run, onExplain }: { run: WorkflowRun; onExplain: (topic: string, prompt: string) => void }) {
  const risks = asArray(getOutput(run, "risks")?.risks);
  const threats = asArray(run.threat_model?.threat_inventory);

  if (!risks.length && !threats.length) {
    return <EmptyState title="No risk analysis" description="Re-run the pipeline to generate the risk register and threat model." />;
  }

  return (
    <Card
      title="Security register"
      description={`${risks.length} risk${risks.length === 1 ? "" : "s"} · ${threats.length} threat${threats.length === 1 ? "" : "s"} · sortable and filterable.`}
      action={
        <Button size="sm" variant="ghost" onClick={() => onExplain("Risks", "Explain the top risks")}>
          Explain
        </Button>
      }
    >
      <SecurityRegister risks={risks} threats={threats} />
    </Card>
  );
}

function ComplianceTab({
  project,
  run,
  onExplain,
}: {
  project: any;
  run: WorkflowRun;
  onExplain: (topic: string, prompt: string) => void;
}) {
  const frameworks = asArray(getOutput(run, "compliance")?.frameworks);
  if (!frameworks.length) {
    return <EmptyState title="No compliance findings" description="Re-run the pipeline to map this architecture to its compliance frameworks." />;
  }

  return (
    <Card
      title="Compliance coverage"
      description="Generated assessment mapped to SOC 2, ISO 27001, HIPAA, and any additional frameworks in scope."
      action={
        <Button size="sm" variant="ghost" onClick={() => onExplain("Compliance", "Explain this compliance finding")}>
          Explain
        </Button>
      }
    >
      <ComplianceReport frameworks={frameworks} scope={asArray<string>(project.frameworks)} />
    </Card>
  );
}

function CostTab({ run, onExplain }: { run: WorkflowRun; onExplain: (topic: string, prompt: string) => void }) {
  const costOutput = getOutput(run, "cost_modeling");
  const breakdownEntries =
    run.cost_breakdown && typeof run.cost_breakdown === "object"
      ? Object.entries(run.cost_breakdown).filter(([key, val]) => key !== "monte_carlo" && val && typeof val === "object")
      : [];
  const breakdown = breakdownEntries.map(([, val]) => val);
  const monteCarlo =
    (run.cost_breakdown && typeof run.cost_breakdown === "object" ? run.cost_breakdown.monte_carlo : null) ||
    costOutput?.monte_carlo ||
    null;
  const hasBreakdown = breakdown.length > 0;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Fact label="Estimated monthly" value={run.estimated_monthly_cost != null ? `$${Math.round(run.estimated_monthly_cost).toLocaleString()}` : "—"} />
        <Fact label="Estimated annual" value={run.estimated_annual_cost != null ? `$${Math.round(run.estimated_annual_cost).toLocaleString()}` : "—"} />
        <Fact label="Providers modelled" value={hasBreakdown ? String(breakdown.length) : "—"} />
      </div>

      {monteCarlo && typeof monteCarlo === "object" && (
        <Card
          title="Monte Carlo Cost Simulation"
          description={`${(monteCarlo.num_simulations ?? 10000).toLocaleString()} stochastic load & egress scenarios`}
        >
          <div className="grid gap-3 sm:grid-cols-4">
            <Fact
              label="Base monthly"
              value={monteCarlo.base_monthly_usd != null ? `$${Math.round(monteCarlo.base_monthly_usd).toLocaleString()}` : "—"}
            />
            <Fact
              label="P50 median"
              value={monteCarlo.p50_estimated_usd != null ? `$${Math.round(monteCarlo.p50_estimated_usd).toLocaleString()}` : "—"}
            />
            <Fact
              label="P90 worst-case"
              value={monteCarlo.p90_worst_case_usd != null ? `$${Math.round(monteCarlo.p90_worst_case_usd).toLocaleString()}` : "—"}
            />
            <Fact
              label="P99 spike-case"
              value={monteCarlo.p99_spike_case_usd != null ? `$${Math.round(monteCarlo.p99_spike_case_usd).toLocaleString()}` : "—"}
            />
          </div>
        </Card>
      )}

      {hasBreakdown ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {breakdown.map((estimate: any, index) => (
            <Card
              key={`${estimate.provider}-${index}`}
              title={estimate.provider || "Cloud provider"}
              description={estimate.monthly_total != null ? `$${Math.round(estimate.monthly_total).toLocaleString()}/mo` : undefined}
              action={
                <Button size="sm" variant="ghost" onClick={() => onExplain("Cost Estimate", "Explain this cost estimate")}>
                  Explain
                </Button>
              }
            >
              {estimate.breakdown && (
                <dl className="space-y-2">
                  {Object.entries(estimate.breakdown).map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between text-sm">
                      <dt className="capitalize text-secondary">{key.replace(/_/g, " ")}</dt>
                      <dd className="font-medium tabular-nums text-foreground">${Math.round(Number(value) || 0).toLocaleString()}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {asArray<string>(estimate.optimization_opportunities).length > 0 && (
                <div className="mt-4 border-t border-border pt-4">
                  <h3 className="eyebrow mb-3">Optimizations</h3>
                  <StringList items={estimate.optimization_opportunities} />
                </div>
              )}
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState title="No cost breakdown" description="Re-run the pipeline to model infrastructure cost across providers." />
      )}
    </div>
  );
}

function DecisionsTab({ run, onExplain }: { run: WorkflowRun; onExplain: (topic: string, prompt: string) => void }) {
  const adrs = asArray(run.adrs);
  const [jiraSyncNotice, setJiraSyncNotice] = useState<string | null>(null);
  const [syncingJira, setSyncingJira] = useState(false);

  const handleSyncJira = async () => {
    setSyncingJira(true);
    setJiraSyncNotice(null);
    try {
      const res = await fetchClient(`/projects/${run.project_id}/delivery/sync-jira`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_key: "METIS" }),
      });
      const count = Array.isArray(res.items) ? res.items.length : (res.items_count ?? 0);
      setJiraSyncNotice(
        res.mode === "live"
          ? `Synced ${count} items to Jira (${(res.ticket_keys || []).join(", ")}).`
          : `Exported ${count} delivery epics/stories/tasks into Jira CSV & JSON payload.`,
      );
    } catch (err: any) {
      setJiraSyncNotice(err?.message || "Could not sync backlog to Jira.");
    } finally {
      setSyncingJira(false);
    }
  };

  if (!adrs.length) {
    return <EmptyState title="No decision records" description="Re-run the pipeline to generate architecture decision records." />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-5 py-4 shadow-card">
        <div>
          <p className="text-sm font-medium text-foreground">Delivery & ADR Backlog Sync</p>
          <p className="text-xs text-secondary">Export epics, tasks, and ADRs to Jira or download structured CSV.</p>
        </div>
        <Button size="sm" variant="secondary" disabled={syncingJira} onClick={handleSyncJira}>
          {syncingJira ? "Syncing..." : "Sync Delivery Backlog to Jira"}
        </Button>
      </div>
      {jiraSyncNotice && (
        <p className="rounded-xl border border-accent/30 bg-accent/10 px-4 py-2.5 text-xs text-foreground">
          {jiraSyncNotice}
        </p>
      )}
      {adrs.map((adr, index) => (
        <Card
          key={`${adr.decision}-${index}`}
          title={adr.decision}
          description={adr.context}
          action={
            <Button size="sm" variant="ghost" onClick={() => onExplain("Architecture Decision", "Explain this decision")}>
              Explain
            </Button>
          }
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <h3 className="eyebrow mb-3">Alternatives considered</h3>
              <StringList items={adr.alternatives_considered} />
            </div>
            <div>
              <h3 className="eyebrow mb-3">Rejected alternatives</h3>
              <StringList items={adr.rejected_alternatives} emptyLabel="None recorded." />
            </div>
            <div>
              <h3 className="eyebrow mb-3">Pros</h3>
              <StringList items={adr.pros} />
            </div>
            <div>
              <h3 className="eyebrow mb-3">Cons</h3>
              <StringList items={adr.cons} />
            </div>
          </div>
          {adr.final_recommendation && (
            <div className="mt-4 border-l-2 border-primary bg-primary/[0.06] p-4">
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-primary">Final recommendation</p>
              <p className="mt-1 text-sm leading-relaxed text-foreground/90">{adr.final_recommendation}</p>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
