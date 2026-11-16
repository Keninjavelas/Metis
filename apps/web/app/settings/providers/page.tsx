"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Server,
  BrainCircuit,
  Trash2,
  Save,
  Activity,
  Zap,
  Globe,
  Lock,
  Loader2,
} from "lucide-react";
import { getProviders, saveProvider, deleteProvider, testProvider } from "@/lib/api/providers";
import { PageHeader, Reveal } from "@/components/editorial";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

export default function ProvidersSettings() {
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState({
    endpoint_url: "",
    model_name: "",
    api_key: "",
  });

  const { data: providers = [], isLoading } = useQuery({
    queryKey: ["providers"],
    queryFn: getProviders
  });

  const { data: testStatus, refetch: runTest, isFetching: isTesting } = useQuery({
    queryKey: ["providerTest"],
    queryFn: testProvider,
    enabled: false
  });

  const [activeForm, setActiveForm] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: saveProvider,
    onSuccess: () => {
      if (typeof window !== "undefined") {
        // Clear any stale browser-only overrides so server-side ProviderConfiguration is authoritative.
        localStorage.removeItem("metis_provider");
        localStorage.removeItem("metis_api_key");
      }
      queryClient.invalidateQueries({ queryKey: ["providers"] });
      setActiveForm(null);
      runTest();
    }
  });

  const deleteMutation = useMutation({
    mutationFn: deleteProvider,
    onSuccess: () => {
      if (typeof window !== "undefined") {
        localStorage.removeItem("metis_provider");
        localStorage.removeItem("metis_api_key");
      }
      queryClient.invalidateQueries({ queryKey: ["providers"] });
      runTest();
    }
  });

  const handleSave = (providerName: string, providerType: string) => {
    const normalizedName = providerName === "generic" ? "openai-compatible" : providerName;
    saveMutation.mutate({
      provider_name: normalizedName,
      provider_type: providerType,
      ...formData
    });
  };

  const getProviderConfig = (name: string) =>
    providers.find((p) => {
      if (name === "openai-compatible") {
        return p.provider_name === "openai-compatible" || p.provider_name === "generic";
      }
      return p.provider_name === name;
    });

  const PROVIDER_DEFS = [
    { name: "deterministic", title: "Deterministic Mode", description: "Static, pattern-based output for testing.", isLocal: true, type: "system", index: "01" },
    { name: "gemini", title: "Google Gemini", description: "High-performance multimodal intelligence.", isLocal: false, type: "byok", index: "02" },
    { name: "openai", title: "OpenAI GPT-4", description: "The industry standard for reasoning.", isLocal: false, type: "byok", index: "03" },
    { name: "anthropic", title: "Anthropic Claude", description: "Advanced safety and complex reasoning.", isLocal: false, type: "byok", index: "04" },
    { name: "ollama", title: "Ollama (Local)", description: "Run open-source models on your machine.", isLocal: true, type: "byok", index: "05" },
    { name: "openai-compatible", title: "OpenAI Compatible", description: "Connect to custom LLM endpoints.", isLocal: true, type: "byok", index: "06" },
  ];

  return (
    <div className="flex flex-1 flex-col overflow-y-auto xl:flex-row xl:overflow-hidden">
      <div className="flex-1 px-5 py-10 lg:px-8 lg:py-14 xl:overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-10">
          <PageHeader
            index="01"
            kicker="Provider registry"
            title={
              <>
                Bring your own <em className="text-primary">intelligence.</em>
              </>
            }
            description="Configure your Bring-Your-Own-Key (BYOK) providers. Keys are encrypted at rest by the API and are never stored in your browser."
            meta="BYOK / 001"
          />

          {isLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : (
            <div className="space-y-4">
              {PROVIDER_DEFS.map((def, i) => {
                const config = getProviderConfig(def.name);
                const isEditing = activeForm === def.name;

                return (
                  <Reveal key={def.name} delay={Math.min(i * 0.04, 0.24)}>
                    <div
                      className={cn(
                        "overflow-hidden rounded-2xl border bg-surface shadow-card transition-shadow hover:shadow-card-hover",
                        config?.is_configured ? "border-primary/25" : "border-border"
                      )}
                    >
                      <div className="p-5">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="flex gap-4">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                              {def.isLocal ? <Server className="h-5 w-5" /> : <BrainCircuit className="h-5 w-5" />}
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] font-medium tabular-nums text-secondary/60">{def.index}</span>
                                <h3 className="font-display text-xl leading-none text-foreground">{def.title}</h3>
                                {config?.is_configured && <span className="tag tag-accent">Configured</span>}
                              </div>
                              <p className="mt-1.5 text-sm text-secondary">{def.description}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {config?.is_configured && !isEditing && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => deleteMutation.mutate(config.id)}
                                className="text-secondary hover:text-primary"
                                aria-label={`Remove ${def.title} configuration`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                            {!isEditing ? (
                              <Button variant="secondary" size="sm" onClick={() => {
                                setActiveForm(def.name);
                                setFormData({
                                  endpoint_url: config?.endpoint_url || "",
                                  model_name: config?.model_name || "",
                                  api_key: ""
                                });
                              }}>
                                {config?.is_configured ? "Update" : "Configure"}
                              </Button>
                            ) : (
                              <Button variant="ghost" size="sm" onClick={() => setActiveForm(null)}>
                                Cancel
                              </Button>
                            )}
                          </div>
                        </div>

                        {isEditing && (
                          <div className="mt-6 space-y-4 rounded-xl border border-border bg-background/60 p-5">
                            <div className="grid gap-5 sm:grid-cols-2">
                              {def.isLocal && (
                                <div className="space-y-2">
                                  <label className="flex items-center gap-1.5 text-xs font-medium text-secondary" htmlFor={`endpoint-${def.name}`}>
                                    <Globe className="h-3 w-3" /> Endpoint URL
                                  </label>
                                  <input
                                    id={`endpoint-${def.name}`}
                                    placeholder="http://localhost:11434"
                                    value={formData.endpoint_url}
                                    onChange={(e) => setFormData({ ...formData, endpoint_url: e.target.value })}
                                    className="input-base font-mono"
                                  />
                                </div>
                              )}
                              <div className="space-y-2">
                                <label className="flex items-center gap-1.5 text-xs font-medium text-secondary" htmlFor={`model-${def.name}`}>
                                  <Zap className="h-3 w-3" /> Model Name
                                </label>
                                <input
                                  id={`model-${def.name}`}
                                  placeholder="e.g., gpt-4o, claude-3-opus"
                                  value={formData.model_name}
                                  onChange={(e) => setFormData({ ...formData, model_name: e.target.value })}
                                  className="input-base font-mono"
                                />
                              </div>
                            </div>

                            <div className="space-y-2">
                              <label className="flex items-center gap-1.5 text-xs font-medium text-secondary" htmlFor={`key-${def.name}`}>
                                <Lock className="h-3 w-3" /> API Key
                              </label>
                              <input
                                id={`key-${def.name}`}
                                type="password"
                                placeholder="sk-..."
                                value={formData.api_key}
                                onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
                                className="input-base font-mono"
                              />
                            </div>

                            <div className="flex justify-end">
                              <Button
                                onClick={() => handleSave(def.name, def.type)}
                                disabled={saveMutation.isPending}
                                className="gap-2"
                              >
                                {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Save configuration
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <aside className="w-full space-y-8 border-t border-border bg-surface/40 px-6 py-10 xl:w-[320px] xl:overflow-y-auto xl:border-l xl:border-t-0">
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h3 className="eyebrow">System status</h3>
            <span className="text-[11px] font-medium text-secondary/60">02</span>
          </div>
          <div className="space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-card">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">Active resolver</span>
              <span className="text-xs font-medium capitalize text-foreground">
                {isTesting ? "Testing…" : testStatus?.provider_name || "Not tested"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">Resolver status</span>
              {testStatus?.status === "reachable" ? (
                <span className="tag tag-accent">Reachable</span>
              ) : testStatus?.status === "error" ? (
                <span className="tag text-primary">Error</span>
              ) : (
                <span className="tag">Not tested</span>
              )}
            </div>
            {testStatus?.detail && (
              <p className="border-t border-border pt-3 text-[11px] leading-relaxed text-secondary">{testStatus.detail}</p>
            )}
          </div>
          <Button
            variant="secondary"
            className="w-full gap-2"
            onClick={() => runTest()}
            disabled={isTesting}
          >
            {isTesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Activity className="h-4 w-4" />}
            Test active provider
          </Button>
        </section>

        <section className="rounded-2xl border border-primary/20 bg-primary/[0.05] p-5">
          <div className="flex items-center gap-2.5 text-primary">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10">
              <Lock className="h-3.5 w-3.5" />
            </span>
            <h4 className="text-[11px] font-semibold uppercase tracking-[0.12em]">Security notice</h4>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-secondary">
            API keys are encrypted at rest on the server and are never returned by the API. Metis only sends them to
            the provider endpoint you configure.
          </p>
        </section>
      </aside>
    </div>
  );
}
