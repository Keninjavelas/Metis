"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardCopy, Code2, Plus, Search, X } from "lucide-react";

import { PageHeader, Reveal, SectionHeading } from "@/components/editorial";
import { Button } from "@/components/ui";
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
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="01"
          kicker="Plugins"
          title={
            <>
              Borrow a <em className="text-primary">proven pattern.</em>
            </>
          }
          description="Reference YAML configurations for common architectures. Copy one into your own project, or submit a new configuration for review."
          meta="Reference library"
          actions={
            <Button onClick={() => setIsSubmitOpen(true)} className="gap-2">
              <Plus className="h-4 w-4" />
              Submit plugin
            </Button>
          }
        />

        {notice && (
          <div className="flex items-start gap-2 rounded-xl border border-accent/25 bg-accent/[0.06] px-4 py-3 text-[13px] text-accent">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="flex-1">{notice}</p>
            <button onClick={() => setNotice(null)} aria-label="Dismiss" className="text-current/70 hover:text-current">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {copyError && (
          <div className="rounded-xl border border-primary/25 bg-primary/[0.05] px-4 py-3 text-[13px] text-primary">{copyError}</div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary/50" />
            <input
              type="text"
              placeholder="Search by name, category, or description"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              aria-label="Search plugins"
              className="h-10 w-full rounded-xl border border-border bg-surface pl-10 pr-3 text-[13px] text-foreground shadow-xs outline-none transition-all placeholder:text-secondary/45 focus:border-primary/50 focus:ring-4 focus:ring-primary/10"
            />
          </div>
          <span className="text-[11px] font-medium text-secondary">
            {plugins.length} plugin{plugins.length === 1 ? "" : "s"}
          </span>
        </div>

        {isLoading ? (
          <p className="flex items-center gap-2 text-[13px] text-secondary">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
            Loading plugins…
          </p>
        ) : isError ? (
          <div className="rounded-xl border border-primary/25 bg-primary/[0.05] px-4 py-3 text-[13px] text-primary">
            Plugins could not be loaded. Check the API connection and try again.
          </div>
        ) : plugins.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface/60 px-6 py-16 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Code2 className="h-5 w-5" />
            </span>
            <p className="mt-4 font-display text-2xl text-foreground">No plugins match this search.</p>
            <p className="mt-1.5 text-[13px] text-secondary">Try a different term, or submit the first one.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-stretch gap-4 [&>div]:h-full md:grid-cols-2 lg:grid-cols-3">
            {plugins.map((plugin, index) => (
              <Reveal key={plugin.id} delay={Math.min(index * 0.03, 0.2)} className="h-full">
                <div className="group flex h-full flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-card transition-all duration-300 hover:border-foreground/15 hover:shadow-card-hover">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="tag">{plugin.category}</span>
                      <span className="text-[10px] font-medium text-secondary/60">
                        {plugin.download_count} copies
                      </span>
                    </div>
                    <h2 className="font-display text-xl leading-tight text-foreground">{plugin.name}</h2>
                    <p className="line-clamp-3 text-[13px] leading-relaxed text-secondary">{plugin.description}</p>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-border pt-3.5">
                    <span className="truncate text-[11px] text-secondary">
                      By {plugin.author}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        onClick={() => setPreviewPlugin(plugin)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium text-secondary transition-colors hover:border-foreground/25 hover:text-foreground"
                      >
                        <Code2 className="h-3 w-3" />
                        View
                      </button>
                      <button
                        onClick={() => copyMutation.mutate(plugin)}
                        disabled={copyMutation.isPending && copyMutation.variables?.id === plugin.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/10 disabled:opacity-60"
                      >
                        <ClipboardCopy className="h-3 w-3" />
                        Copy YAML
                      </button>
                    </div>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        )}
      </div>

      {previewPlugin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl space-y-4 rounded-2xl border border-border bg-surface p-6 shadow-float">
            <button
              onClick={() => setPreviewPlugin(null)}
              className="absolute right-4 top-4 rounded-lg p-1 text-secondary transition-colors hover:bg-background hover:text-foreground"
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="space-y-2 border-b border-border pb-4 pr-8">
              <span className="tag">{previewPlugin.category}</span>
              <h3 className="font-display text-2xl text-foreground">{previewPlugin.name}</h3>
              <p className="text-[13px] leading-relaxed text-secondary">{previewPlugin.description}</p>
            </div>
            <pre className="custom-scrollbar max-h-80 overflow-x-auto rounded-xl border border-white/10 bg-[#0d0c0b] p-4 font-mono text-[11px] leading-relaxed text-[#8fb8a6]">
              {previewPlugin.yaml_config}
            </pre>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPreviewPlugin(null)}>
                Close
              </Button>
              <Button onClick={() => copyMutation.mutate(previewPlugin)} className="gap-2">
                <ClipboardCopy className="h-4 w-4" />
                Copy YAML
              </Button>
            </div>
          </div>
        </div>
      )}

      {isSubmitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="relative max-h-[90vh] w-full max-w-lg space-y-5 overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-float">
            <button
              onClick={() => setIsSubmitOpen(false)}
              className="absolute right-4 top-4 rounded-lg p-1 text-secondary transition-colors hover:bg-background hover:text-foreground"
              aria-label="Close submission form"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="space-y-1 border-b border-border pb-4 pr-8">
              <span className="eyebrow">Contribution / 001</span>
              <h3 className="mt-2 font-display text-2xl text-foreground">Submit a plugin</h3>
              <p className="text-[13px] leading-relaxed text-secondary">New plugins are reviewed by an admin before they appear in the library.</p>
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                submitMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor="plugin-name" className="field-label">
                    Name
                  </label>
                  <input
                    id="plugin-name"
                    required
                    value={formName}
                    onChange={(event) => setFormName(event.target.value)}
                    className="input-base"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="plugin-category" className="field-label">
                    Category
                  </label>
                  <input
                    id="plugin-category"
                    value={formCategory}
                    onChange={(event) => setFormCategory(event.target.value)}
                    className="input-base"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="plugin-description" className="field-label">
                  Description
                </label>
                <textarea
                  id="plugin-description"
                  rows={3}
                  value={formDescription}
                  onChange={(event) => setFormDescription(event.target.value)}
                  className="input-base resize-y"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="plugin-yaml" className="field-label">
                  YAML configuration
                </label>
                <textarea
                  id="plugin-yaml"
                  rows={8}
                  required
                  value={formYaml}
                  onChange={(event) => setFormYaml(event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0d0c0b] p-3 font-mono text-[11px] leading-relaxed text-[#8fb8a6] outline-none transition-colors focus:border-primary/60"
                />
              </div>

              {submitMutation.isError && (
                <p className="rounded-xl border border-primary/25 bg-primary/[0.05] px-3 py-2 text-[13px] text-primary">
                  {submitMutation.error instanceof Error
                    ? submitMutation.error.message
                    : "Could not submit the plugin. Try again."}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <Button type="button" variant="outline" onClick={() => setIsSubmitOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitMutation.isPending}>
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
