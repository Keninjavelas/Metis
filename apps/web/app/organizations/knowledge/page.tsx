"use client";

import { useState } from "react";
import { ArrowUpRight, Loader2, Search, Sparkles } from "lucide-react";
import { PageHeader, Reveal, SectionHeading } from "@/components/editorial";
import { Button } from "@/components/ui";
import { fetchClient } from "@/lib/api/client";

interface SearchResult {
  id: string;
  project_id: string;
  resource_type: string;
  content: string;
  similarity: number;
}

const SUGGESTIONS = [
  { label: "PCI compliance", query: "PCI Compliance architecture" },
  { label: "Multi-region failover", query: "Multi-region failover" },
  { label: "Authentication flows", query: "Authentication flows" },
];

export default function KnowledgeBasePage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = async (value: string) => {
    if (!value.trim()) return;

    setLoading(true);
    setHasSearched(true);
    setError(null);
    try {
      const data = await fetchClient("/search/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: value, top_k: 5 }),
      });
      setResults(data.results ?? []);
    } catch (err) {
      console.error(err);
      setResults([]);
      setError(
        err instanceof Error ? err.message : "The knowledge index could not be searched. Try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    await runSearch(query);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-5xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="11"
          kicker="Organization / Memory"
          title="Institutional memory."
          description="Semantic retrieval across approved architectures and decision records. Ask a question the way you would ask a colleague."
          meta="Semantic index"
        />

        <Reveal>
          <section className="ink-invert relative overflow-hidden px-6 py-10 sm:px-10 sm:py-14">
            <span className="pointer-events-none absolute -right-10 -top-16 font-display text-[13rem] leading-none opacity-[0.06]" aria-hidden>
              ?
            </span>
            <p className="font-mono text-2xs uppercase tracking-[0.22em] opacity-60">Ask the archive</p>
            <h2 className="mt-3 max-w-xl font-display text-4xl leading-[0.95] tracking-[-0.02em] sm:text-5xl">
              What has already been decided?
            </h2>

            <form onSubmit={handleSearch} className="relative z-10 mt-8 flex flex-col gap-4 sm:flex-row">
              <div className="relative flex-1">
                <Search className="absolute left-0 top-1/2 h-5 w-5 -translate-y-1/2 opacity-50" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="e.g. How do we handle payment processing?"
                  aria-label="Search the knowledge base"
                  className="w-full border-0 border-b border-background/30 bg-transparent py-3 pl-8 font-body text-lg outline-none placeholder:opacity-40 focus:border-background"
                />
              </div>
              <Button
                type="submit"
                disabled={loading}
                className="border-background bg-background text-foreground hover:border-primary hover:bg-primary hover:text-primary-foreground"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
              </Button>
            </form>

            <div className="relative z-10 mt-6 flex flex-wrap items-center gap-3">
              <span className="font-mono text-[9px] uppercase tracking-[0.18em] opacity-50">Try</span>
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion.query}
                  type="button"
                  onClick={() => {
                    setQuery(suggestion.query);
                    void runSearch(suggestion.query);
                  }}
                  className="border border-background/25 px-2.5 py-1 font-mono text-2xs uppercase tracking-[0.12em] opacity-70 transition-opacity hover:border-background/70 hover:opacity-100"
                >
                  {suggestion.label}
                </button>
              ))}
            </div>
          </section>
        </Reveal>

        {hasSearched && (
          <section className="space-y-5">
            <SectionHeading
              index="01"
              title="Knowledge fragments"
              meta={loading ? "Retrieving" : `${results.length} match${results.length === 1 ? "" : "es"}`}
            />

            {loading ? (
              <div className="flex flex-col items-center gap-4 border border-border py-20">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
                <p className="font-mono text-2xs uppercase tracking-[0.16em] text-secondary">
                  Searching approved knowledge
                </p>
              </div>
            ) : error ? (
              <div className="border border-primary/30 bg-primary/5 px-6 py-5 text-sm text-primary">{error}</div>
            ) : results.length > 0 ? (
              <div className="divide-y divide-border border-y border-border">
                {results.map((result, index) => (
                  <Reveal key={result.id} delay={Math.min(index * 0.06, 0.3)} y={10}>
                    <article className="group grid gap-5 py-6 sm:grid-cols-[7rem_1fr]">
                      <div>
                        <p className="stat-value text-4xl text-primary">
                          {(result.similarity * 100).toFixed(0)}
                          <span className="font-mono text-sm">%</span>
                        </p>
                        <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.16em] text-secondary">
                          Similarity
                        </p>
                        <span className="tag mt-4">{result.resource_type}</span>
                      </div>
                      <div>
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                          {result.content}
                        </p>
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-secondary/60">
                            Project / {result.project_id.split("-")[0]}
                          </span>
                          <a
                            href={`/projects/${result.project_id}`}
                            className="link-arrow text-primary"
                          >
                            Source project
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    </article>
                  </Reveal>
                ))}
              </div>
            ) : (
              <div className="border border-dashed border-border px-6 py-16 text-center">
                <Sparkles className="mx-auto h-5 w-5 text-secondary/40" />
                <p className="mt-4 font-display text-2xl text-foreground">No semantic matches.</p>
                <p className="mt-1 text-sm text-secondary">
                  Try a broader question, or approve more architecture records first.
                </p>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
