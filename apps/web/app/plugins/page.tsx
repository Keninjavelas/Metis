"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardCopy, Code2, Plus, Puzzle, Search, X } from "lucide-react";

import { Badge, Button, Input, Textarea } from "@/components/ui";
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

export default function PluginLibraryPage() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [previewPlugin, setPreviewPlugin] = useState<PluginItem | null>(null);
  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState("Infrastructure");
  const [formDescription, setFormDescription] = useState("");
  const [formYaml, setFormYaml] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  const { data: plugins = [], isLoading, isError } = useQuery<PluginItem[]>({
    queryKey: ["plugins", searchQuery],
    queryFn: () => fetchClient(`/api/plugins${searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : ""}`),
  });

  const copyMutation = useMutation({
    mutationFn: (plugin: PluginItem) => fetchClient(`/api/plugins/${plugin.id}/install`),
    onSuccess: async (data, plugin) => {
      setCopyError(null);
      try {
        await navigator.clipboard.writeText(data.yaml_config);
        setNotice(`Copied the ${plugin.name} YAML to your clipboard.`);
      } catch {
        setPreviewPlugin(plugin);
        setNotice("Clipboard access was denied. Copy the YAML from the preview.");
      }
      queryClient.invalidateQueries({ queryKey: ["plugins"] });
    },
    onError: () => {
      setCopyError("Could not load this plugin configuration. Try again.");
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
      setNotice("Plugin submitted. An admin can review it in the approval queue.");
      queryClient.invalidateQueries({ queryKey: ["plugins"] });
    },
  });

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 lg:px-8">
        <header className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-start">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
              <Puzzle className="h-3.5 w-3.5" />
              Plugins
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Plugin library</h1>
            <p className="mt-2 max-w-2xl text-sm text-secondary">
              Reference YAML configurations for common architectures. Copy one into your own project, or submit a new
              configuration for review.
            </p>
          </div>
          <Button onClick={() => setIsSubmitOpen(true)} className="gap-2 self-start rounded-lg">
            <Plus className="h-4 w-4" />
            Submit plugin
          </Button>
        </header>

        {notice && (
          <div className="flex items-start gap-2 rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-700 dark:text-green-400">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="flex-1">{notice}</p>
            <button onClick={() => setNotice(null)} aria-label="Dismiss" className="text-current/70 hover:text-current">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {copyError && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-400">
            {copyError}
          </div>
        )}

        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/50" />
          <input
            type="text"
            placeholder="Search by name, category, or description"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="w-full rounded-lg border border-border bg-surface py-2 pl-9 pr-4 text-sm text-foreground outline-none placeholder:text-secondary/50 focus:border-primary"
          />
        </div>

        {isLoading ? (
          <p className="text-sm text-secondary">Loading plugins…</p>
        ) : isError ? (
          <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-400">
            Plugins could not be loaded. Check the API connection and try again.
          </div>
        ) : plugins.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface px-5 py-10 text-center">
            <p className="text-sm font-medium text-foreground">No plugins match this search.</p>
            <p className="mt-1 text-sm text-secondary">Try a different term, or submit the first one.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {plugins.map((plugin) => (
              <div key={plugin.id} className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="primary">{plugin.category}</Badge>
                    <span className="text-[11px] text-secondary">{plugin.download_count} copies</span>
                  </div>
                  <h2 className="text-sm font-semibold text-foreground">{plugin.name}</h2>
                  <p className="line-clamp-3 text-sm text-secondary">{plugin.description}</p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="truncate text-xs text-secondary">By {plugin.author}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      onClick={() => setPreviewPlugin(plugin)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-secondary transition-colors hover:bg-secondary/5 hover:text-foreground"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      View
                    </button>
                    <button
                      onClick={() => copyMutation.mutate(plugin)}
                      disabled={copyMutation.isPending && copyMutation.variables?.id === plugin.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/20 bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20 disabled:opacity-60"
                    >
                      <ClipboardCopy className="h-3.5 w-3.5" />
                      Copy YAML
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {previewPlugin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl space-y-4 rounded-xl border border-border bg-surface p-5 shadow-2xl">
            <button
              onClick={() => setPreviewPlugin(null)}
              className="absolute right-3 top-3 rounded-lg p-1 text-secondary hover:bg-secondary/10 hover:text-foreground"
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="space-y-1 pr-8">
              <Badge tone="primary">{previewPlugin.category}</Badge>
              <h3 className="text-base font-semibold text-foreground">{previewPlugin.name}</h3>
              <p className="text-sm text-secondary">{previewPlugin.description}</p>
            </div>
            <pre className="custom-scrollbar max-h-80 overflow-x-auto rounded-lg border border-border bg-slate-950 p-4 font-mono text-xs text-green-400">
              {previewPlugin.yaml_config}
            </pre>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPreviewPlugin(null)} className="rounded-lg">
                Close
              </Button>
              <Button onClick={() => copyMutation.mutate(previewPlugin)} className="gap-2 rounded-lg">
                <ClipboardCopy className="h-4 w-4" />
                Copy YAML
              </Button>
            </div>
          </div>
        </div>
      )}

      {isSubmitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-lg space-y-4 rounded-xl border border-border bg-surface p-5 shadow-2xl">
            <button
              onClick={() => setIsSubmitOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1 text-secondary hover:bg-secondary/10 hover:text-foreground"
              aria-label="Close submission form"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="space-y-1 pr-8">
              <h3 className="text-base font-semibold text-foreground">Submit a plugin</h3>
              <p className="text-sm text-secondary">New plugins are reviewed by an admin before they appear in the library.</p>
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                submitMutation.mutate();
              }}
              className="space-y-3"
            >
              <div className="space-y-1">
                <label htmlFor="plugin-name" className="text-xs font-medium text-secondary">
                  Name
                </label>
                <Input
                  id="plugin-name"
                  required
                  value={formName}
                  onChange={(event) => setFormName(event.target.value)}
                  className="rounded-lg py-2 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="plugin-category" className="text-xs font-medium text-secondary">
                  Category
                </label>
                <Input
                  id="plugin-category"
                  value={formCategory}
                  onChange={(event) => setFormCategory(event.target.value)}
                  className="rounded-lg py-2 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="plugin-description" className="text-xs font-medium text-secondary">
                  Description
                </label>
                <Textarea
                  id="plugin-description"
                  rows={3}
                  value={formDescription}
                  onChange={(event) => setFormDescription(event.target.value)}
                  className="rounded-lg py-2 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="plugin-yaml" className="text-xs font-medium text-secondary">
                  YAML configuration
                </label>
                <Textarea
                  id="plugin-yaml"
                  rows={8}
                  required
                  value={formYaml}
                  onChange={(event) => setFormYaml(event.target.value)}
                  className="rounded-lg bg-slate-950 py-2 font-mono text-xs text-green-400"
                />
              </div>

              {submitMutation.isError && (
                <p className="text-sm text-red-500">
                  {submitMutation.error instanceof Error
                    ? submitMutation.error.message
                    : "Could not submit the plugin. Try again."}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setIsSubmitOpen(false)} className="rounded-lg">
                  Cancel
                </Button>
                <Button type="submit" disabled={submitMutation.isPending} className="rounded-lg">
                  {submitMutation.isPending ? "Submitting…" : "Submit plugin"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
