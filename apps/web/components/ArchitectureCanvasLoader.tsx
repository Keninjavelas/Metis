'use client';

import { useState, useEffect, useMemo } from 'react';
import { ArchitectureCanvas } from './ArchitectureCanvas';
import { getArtifactDownloadUrl } from '@/lib/api/artifacts';
import { Loader2 } from 'lucide-react';

interface ArchitectureCanvasLoaderProps {
  artifactId: string;
  projectId?: string;
  readOnly?: boolean;
}

export function ArchitectureCanvasLoader({ artifactId, projectId, readOnly = false }: ArchitectureCanvasLoaderProps) {
  const [architectureData, setArchitectureData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchArtifact() {
      setIsLoading(true);
      try {
        const url = getArtifactDownloadUrl(artifactId);
        const res = await fetch(url);
        if (!res.ok) throw new Error('Failed to fetch architecture data');
        const data = await res.json();
        setArchitectureData(data);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    }
    fetchArtifact();
  }, [artifactId]);

  // Transform the backend JSON into the shape ArchitectureCanvas expects
  const canvasData = useMemo(() => {
    if (!architectureData || !architectureData.services) return { nodes: [], edges: [] };
    
    const nodes = architectureData.services.map((comp: any) => {
      const isDb = comp.name.toLowerCase().includes('db') || comp.name.toLowerCase().includes('data') || comp.name.toLowerCase().includes('redis') || comp.name.toLowerCase().includes('postgres');
      const isSec = comp.name.toLowerCase().includes('security') || comp.name.toLowerCase().includes('auth') || comp.name.toLowerCase().includes('gateway') || comp.name.toLowerCase().includes('waf');
      const isUi = comp.name.toLowerCase().includes('ui') || comp.name.toLowerCase().includes('frontend') || comp.name.toLowerCase().includes('web');
      const isApi = comp.name.toLowerCase().includes('api') || comp.name.toLowerCase().includes('service');

      return {
        id: comp.name, // Using name as ID for simplicity
        label: comp.name,
        type: 'custom',
        cost: Math.floor(Math.random() * 500) + 50, // Simulated cost
        risk: isSec ? 'Low' : (Math.random() > 0.7 ? 'Medium' : 'Low'), // Simulated risk
        description: comp.responsibility,
        isDatabase: isDb,
        isSecurity: isSec,
        isFrontend: isUi,
        isApi: isApi,
      };
    });

    // Generate some simulated edges based on the order
    const edges = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      edges.push({
        source: nodes[i].id,
        target: nodes[i + 1].id,
        label: 'HTTP/gRPC',
      });
      // Add a couple of cross-connections for visual complexity
      if (i < nodes.length - 2 && Math.random() > 0.5) {
        edges.push({
          source: nodes[i].id,
          target: nodes[i + 2].id,
          label: 'Async Events',
        });
      }
    }

    return { nodes, edges };
  }, [architectureData]);

  if (isLoading) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-[#0B1020] rounded-3xl border border-border/40 shadow-2xl">
        <div className="flex flex-col items-center gap-4 text-primary">
          <Loader2 className="h-8 w-8 animate-spin" />
          <span className="text-xs font-black uppercase tracking-widest">Loading Architecture Blueprint...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-red-900/10 rounded-3xl border border-red-500/20">
        <span className="text-red-400 font-bold">{error}</span>
      </div>
    );
  }

  return <ArchitectureCanvas architectureData={canvasData} projectId={projectId} readOnly={readOnly} />;
}
