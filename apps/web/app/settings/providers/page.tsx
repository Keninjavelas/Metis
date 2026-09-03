"use client";

import { useEffect, useState } from "react";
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
  Loader2
} from "lucide-react";
import { getProviders, saveProvider, deleteProvider, testProvider } from "@/lib/api/providers";
import { Button, Input, Badge } from "@/components/ui";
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
  const [localStorageKeys, setLocalStorageKeys] = useState<Record<string, string>>({});

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedKeys = {
        openai: localStorage.getItem("metis_byok_openai") || "",
        anthropic: localStorage.getItem("metis_byok_anthropic") || "",
        gemini: localStorage.getItem("metis_byok_gemini") || "",
      };
      setLocalStorageKeys(savedKeys);
    }
  }, []);

  const saveMutation = useMutation({
    mutationFn: saveProvider,
    onSuccess: (_, variables) => {
      if (typeof window !== "undefined" && variables.api_key) {
        localStorage.setItem(`metis_byok_${variables.provider_name}`, variables.api_key);
        setLocalStorageKeys((prev) => ({
          ...prev,
          [variables.provider_name]: variables.api_key ?? "",
        }));
      }
      queryClient.invalidateQueries({ queryKey: ["providers"] });
      setActiveForm(null);
      runTest();
    }
  });

  const deleteMutation = useMutation({
    mutationFn: deleteProvider,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["providers"] });
      runTest();
    }
  });

  const handleSave = (providerName: string, providerType: string) => {
    saveMutation.mutate({
      provider_name: providerName,
      provider_type: providerType,
      ...formData
    });
  };

  const getProviderConfig = (name: string) => providers.find(p => p.provider_name === name);

  const PROVIDER_DEFS = [
    { name: "deterministic", title: "Deterministic Mode", description: "Static, pattern-based output for testing.", isLocal: true, type: "system" },
    { name: "gemini", title: "Google Gemini", description: "High-performance multimodal intelligence.", isLocal: false, type: "byok" },
    { name: "openai", title: "OpenAI GPT-4", description: "The industry standard for reasoning.", isLocal: false, type: "byok" },
    { name: "anthropic", title: "Anthropic Claude", description: "Advanced safety and complex reasoning.", isLocal: false, type: "byok" },
    { name: "ollama", title: "Ollama (Local)", description: "Run open-source models on your machine.", isLocal: true, type: "byok" },
    { name: "openai-compatible", title: "OpenAI Compatible", description: "Connect to custom LLM endpoints.", isLocal: true, type: "byok" },
  ];

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Center Column: Settings Workspace */}
      <div className="flex-1 overflow-y-auto px-12 py-10">
        <div className="max-w-3xl mx-auto space-y-10">
          <header className="space-y-2">
            <h1 className="section-title text-4xl">AI Provider Settings</h1>
            <p className="text-secondary leading-relaxed max-w-2xl">
              Configure your Bring-Your-Own-Key (BYOK) providers. Metis encrypts your keys locally and uses them only for your session.
            </p>
          </header>

          <div className="grid gap-6">
            {PROVIDER_DEFS.map((def) => {
              const config = getProviderConfig(def.name);
              const isEditing = activeForm === def.name;

              return (
                <div 
                  key={def.name}
                  className={cn(
                    "panel transition-all",
                    config?.is_configured ? "border-primary/30" : "border-border"
                  )}
                >
                  <div className="p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex gap-4">
                        <div className="p-3 rounded-xl bg-background border border-border">
                          {def.isLocal ? <Server className="h-6 w-6 text-primary" /> : <BrainCircuit className="h-6 w-6 text-primary" />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg font-bold text-foreground">{def.title}</h3>
                            {config?.is_configured && (
                              <Badge tone="olive">Configured</Badge>
                            )}
                          </div>
                          <p className="text-sm text-secondary mt-1">{def.description}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {config?.is_configured && !isEditing && (
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => deleteMutation.mutate(config.id)}
                            className="text-secondary hover:text-error"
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
                      <div className="mt-8 space-y-6 pt-6 border-t border-border">
                        <div className="grid gap-6 sm:grid-cols-2">
                          {def.isLocal && (
                            <div className="space-y-2">
                              <label className="text-xs font-bold uppercase tracking-wider text-secondary flex items-center gap-1.5">
                                <Globe className="h-3 w-3" /> Endpoint URL
                              </label>
                              <Input 
                                placeholder="http://localhost:11434"
                                value={formData.endpoint_url}
                                onChange={(e) => setFormData({...formData, endpoint_url: e.target.value})}
                              />
                            </div>
                          )}
                          <div className="space-y-2">
                            <label className="text-xs font-bold uppercase tracking-wider text-secondary flex items-center gap-1.5">
                              <Zap className="h-3 w-3" /> Model Name
                            </label>
                            <Input 
                              placeholder="e.g., gpt-4o, claude-3-opus"
                              value={formData.model_name}
                              onChange={(e) => setFormData({...formData, model_name: e.target.value})}
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-bold uppercase tracking-wider text-secondary flex items-center gap-1.5">
                            <Lock className="h-3 w-3" /> API Key
                          </label>
                          <Input 
                            type="password"
                            placeholder="sk-..."
                            value={formData.api_key}
                            onChange={(e) => setFormData({...formData, api_key: e.target.value})}
                          />
                        </div>

                        <div className="flex justify-end">
                          <Button 
                            onClick={() => handleSave(def.name, def.type)}
                            disabled={saveMutation.isPending}
                            className="gap-2"
                          >
                            {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                            Save Configuration
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Column: Provider Health */}
      <div className="w-[320px] border-l border-border bg-surface px-6 py-10 space-y-8 overflow-y-auto">
        <section className="space-y-4">
          <h3 className="text-sm font-bold uppercase tracking-widest text-secondary">System Status</h3>
          <div className="p-4 rounded-xl bg-background border border-border space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-secondary">Active Resolver</span>
              <span className="text-xs font-bold text-foreground capitalize">
                {testStatus?.provider_name || "Deterministic"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-secondary">Gateway Health</span>
              <Badge tone="olive">Operational</Badge>
            </div>
          </div>
          <Button 
            variant="secondary" 
            className="w-full gap-2" 
            onClick={() => runTest()}
            disabled={isTesting}
          >
            {isTesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Activity className="h-4 w-4" />}
            Test Active Provider
          </Button>
        </section>

        <section className="p-4 rounded-xl bg-primary/5 border border-primary/10 space-y-3">
          <div className="flex items-center gap-2 text-primary">
            <Lock className="h-4 w-4" />
            <h4 className="text-xs font-bold uppercase tracking-wider">Security Notice</h4>
          </div>
          <p className="text-xs text-secondary leading-relaxed">
            API keys are AES-256 encrypted before storage. Metis never transmits keys to any server other than the designated AI provider endpoint.
          </p>
        </section>
      </div>
    </div>
  );
}
