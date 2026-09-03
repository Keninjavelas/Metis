"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Code2, Download, Plus, Puzzle, Search, X } from "lucide-react";

import { Button, Badge } from "@/components/ui";
import { fetchClient } from "@/lib/api/client";

interface PluginItem {
  id: string;
  name: string;
  description: string;
  yaml_config: string;
  category: string;
  author: string;
  status: "pending" | "approved" | "rejected";
  download_count: number;
  created_at: string | null;
}

export default function PluginMarketplacePage() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [previewPlugin, setPreviewPlugin] = useState<PluginItem | null>(null);
  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState("Infrastructure");
  const [formDescription, setFormDescription] = useState("");
  const [formYaml, setFormYaml] = useState("");

  const { data: plugins = [] } = useQuery<PluginItem[]>({
    queryKey: ["plugins", searchQuery],
    queryFn: () => fetchClient(`/api/plugins${searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : ""}`),
  });

  const installMutation = useMutation({
    mutationFn: (id: string) => fetchClient(`/api/plugins/${id}/install`),
    onSuccess: async (data) => {
      await navigator.clipboard.writeText(data.yaml_config);
      queryClient.invalidateQueries({ queryKey: ["plugins"] });
      alert("Plugin YAML copied! You can use it in your project settings.");
    },
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      fetchClient("/api/plugins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formName,
          description: formDescription,
          yaml_config: formYaml,
          category: formCategory,
        }),
      }),
    onSuccess: () => {
      setIsSubmitOpen(false);
      setFormName("");
      setFormCategory("Infrastructure");
      setFormDescription("");
      setFormYaml("");
      queryClient.invalidateQueries({ queryKey: ["plugins"] });
      alert("Plugin submitted for approval.");
    },
  });

  return (
    <div className="custom-scrollbar flex-1 space-y-8 overflow-y-auto bg-background p-6 sm:p-10">
      <header className="flex flex-col justify-between gap-6 border-b border-border/40 pb-6 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Puzzle className="h-5 w-5" />
            </div>
            <h1 className="text-3xl font-black tracking-tight text-foreground">Extend Metis with Community Plugins</h1>
          </div>
          <p className="text-sm text-secondary">Browse approved YAML connectors or submit your own for the community repository.</p>
        </div>
        <Button onClick={() => setIsSubmitOpen(true)} className="gap-2 self-start rounded-xl sm:self-auto">
          <Plus className="h-4 w-4" />
          Submit Plugin
        </Button>
      </header>

      <div className="relative max-w-sm">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/50" />
        <input
          type="text"
          placeholder="Search plugins..."
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          className="w-full rounded-xl border border-border/60 bg-card py-2 pl-9 pr-4 text-sm text-foreground placeholder:text-secondary/50 focus:border-primary focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {plugins.map((plugin) => (
          <div key={plugin.id} className="flex flex-col justify-between space-y-4 rounded-2xl border border-border/60 bg-card p-6 shadow-sm transition-all hover:border-primary/40">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Badge tone="primary">{plugin.category}</Badge>
                <span className="text-[11px] font-semibold text-secondary">{plugin.download_count} installs</span>
              </div>
              <h3 className="text-lg font-bold text-foreground">{plugin.name}</h3>
              <p className="line-clamp-3 text-sm text-secondary">{plugin.description}</p>
            </div>

            <div className="flex items-center justify-between border-t border-border/40 pt-4">
              <span className="text-xs font-semibold text-secondary">By {plugin.author}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPreviewPlugin(plugin)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border/80 px-3 py-1.5 text-xs font-semibold text-secondary transition-all hover:bg-secondary/10 hover:text-foreground"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  YAML
                </button>
                <button
                  onClick={() => installMutation.mutate(plugin.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary transition-all hover:bg-primary/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  Install
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {previewPlugin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl space-y-4 rounded-2xl border border-border/80 bg-card p-6 shadow-2xl">
            <button
              onClick={() => setPreviewPlugin(null)}
              className="absolute right-4 top-4 rounded-lg p-1 text-secondary hover:bg-secondary/10 hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="space-y-1">
              <Badge tone="primary">{previewPlugin.category}</Badge>
              <h3 className="text-xl font-bold text-foreground">{previewPlugin.name}</h3>
              <p className="text-sm text-secondary">{previewPlugin.description}</p>
            </div>
            <pre className="custom-scrollbar max-h-80 overflow-x-auto rounded-xl border border-border/60 bg-slate-950 p-4 font-mono text-xs text-green-400">
              {previewPlugin.yaml_config}
            </pre>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setPreviewPlugin(null)}>
                Close
              </Button>
              <Button onClick={() => installMutation.mutate(previewPlugin.id)} className="gap-2">
                <Download className="h-4 w-4" />
                Copy YAML
              </Button>
            </div>
          </div>
        </div>
      )}

      {isSubmitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-lg space-y-4 rounded-2xl border border-border/80 bg-card p-6 shadow-2xl">
            <button
              onClick={() => setIsSubmitOpen(false)}
              className="absolute right-4 top-4 rounded-lg p-1 text-secondary hover:bg-secondary/10 hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-foreground">Submit Community Plugin</h3>
              <p className="text-sm text-secondary">New plugins enter a pending review queue before they appear publicly.</p>
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                submitMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="space-y-1">
                <label className="text-sm font-bold text-foreground">Name</label>
                <input
                  required
                  value={formName}
                  onChange={(event) => setFormName(event.target.value)}
                  className="w-full rounded-xl border border-border/60 bg-background px-3.5 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-sm font-bold text-foreground">Category</label>
                <input
                  value={formCategory}
                  onChange={(event) => setFormCategory(event.target.value)}
                  className="w-full rounded-xl border border-border/60 bg-background px-3.5 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-sm font-bold text-foreground">Description</label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(event) => setFormDescription(event.target.value)}
                  className="w-full rounded-xl border border-border/60 bg-background px-3.5 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-sm font-bold text-foreground">YAML Configuration</label>
                <textarea
                  rows={8}
                  required
                  value={formYaml}
                  onChange={(event) => setFormYaml(event.target.value)}
                  className="w-full rounded-xl border border-border/60 bg-slate-950 p-3 font-mono text-xs text-green-400 focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => setIsSubmitOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitMutation.isPending}>
                  {submitMutation.isPending ? "Submitting..." : "Submit Plugin"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
