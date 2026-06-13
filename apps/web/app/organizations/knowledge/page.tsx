"use client";

import { useState } from "react";
import { Search, Brain, ArrowRight, Loader2, Database, Shield } from "lucide-react";
import { Button, Input, Badge } from "@/components/ui";
import { motion } from "framer-motion";

interface SearchResult {
  id: string;
  project_id: string;
  resource_type: string;
  content: string;
  similarity: number;
}

export default function KnowledgeBasePage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    
    setLoading(true);
    setHasSearched(true);
    try {
      const authData = JSON.parse(localStorage.getItem("metis_auth") || "{}");
      const res = await fetch("http://localhost:8000/api/v1/search/knowledge", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authData.access_token}`
        },
        body: JSON.stringify({ query, top_k: 5 })
      });
      
      if (res.ok) {
        const data = await res.json();
        setResults(data.results);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-12">
      <header className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
            <Brain className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-black tracking-tight text-foreground">Organization Intelligence</h1>
            <p className="text-secondary font-medium">Semantic search across approved architectures and ADRs.</p>
          </div>
        </div>
      </header>

      <div className="bg-secondary/5 border border-border/40 rounded-3xl p-8 space-y-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Database className="w-64 h-64" />
        </div>
        
        <form onSubmit={handleSearch} className="relative z-10 max-w-2xl flex gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-secondary/60" />
            <Input 
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., How do we handle payment processing?" 
              className="pl-12 h-14 text-lg bg-background rounded-2xl shadow-sm border-border/40 focus:border-primary"
            />
          </div>
          <Button type="submit" size="xl" className="rounded-2xl h-14 px-8 shadow-xl" disabled={loading}>
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : "Search RAG"}
          </Button>
        </form>

        <div className="flex gap-4 z-10 relative">
          <Badge tone="primary" className="px-3 py-1 font-bold">Try:</Badge>
          <button onClick={() => setQuery("PCI Compliance architecture")} className="text-sm font-medium text-secondary hover:text-primary transition-colors">PCI Compliance</button>
          <button onClick={() => setQuery("Multi-region failover")} className="text-sm font-medium text-secondary hover:text-primary transition-colors">Multi-region failover</button>
          <button onClick={() => setQuery("Authentication flows")} className="text-sm font-medium text-secondary hover:text-primary transition-colors">Authentication</button>
        </div>
      </div>

      {hasSearched && (
        <div className="space-y-6">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Shield className="h-5 w-5 text-secondary" />
            Extracted Knowledge Fragments
          </h3>
          
          {loading ? (
            <div className="flex justify-center p-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : results.length > 0 ? (
            <div className="grid gap-4">
              {results.map((r, i) => (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  key={r.id} 
                  className="bg-background border border-border/40 rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-colors space-y-4"
                >
                  <div className="flex justify-between items-start">
                    <Badge tone={r.resource_type === 'architecture' ? 'primary' : 'critical'} className="uppercase font-black text-[10px] tracking-wider">
                      {r.resource_type}
                    </Badge>
                    <span className="text-xs font-bold text-primary/60 bg-primary/5 px-2 py-1 rounded-md">
                      {(r.similarity * 100).toFixed(1)}% Match
                    </span>
                  </div>
                  <p className="text-foreground font-medium leading-relaxed whitespace-pre-wrap">
                    {r.content}
                  </p>
                  <div className="pt-4 border-t border-border/40 flex items-center justify-between">
                    <span className="text-xs font-bold text-secondary uppercase tracking-wider">Project ID: {r.project_id.split('-')[0]}...</span>
                    <Button variant="ghost" size="sm" className="text-primary gap-2" onClick={() => window.location.href = `/projects/${r.project_id}`}>
                      View Source Project <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </motion.div>
              ))}
            </div>
          ) : (
            <div className="text-center p-12 bg-secondary/5 rounded-3xl border border-border/40">
              <p className="text-secondary font-medium text-lg">No semantic matches found in approved architectures.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
