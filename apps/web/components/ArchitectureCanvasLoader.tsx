'use client';

import { useState, useEffect, useMemo } from 'react';
import { ArchitectureCanvas } from './ArchitectureCanvas';
import { fetchArtifactBlob } from '@/lib/api/artifacts';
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
    let cancelled = false;
    async function fetchArtifact() {
      setIsLoading(true);
      setError(null);
      try {
        const blob = await fetchArtifactBlob(artifactId);
        const data = JSON.parse(await blob.text());
        if (!cancelled) setArchitectureData(data);
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'Failed to load architecture data.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    fetchArtifact();
    return () => {
      cancelled = true;
    };
  }, [artifactId]);

  const canvasData = useMemo(() => {
    if (!architectureData) return { nodes: [], edges: [] };

    const services = Array.isArray(architectureData.services) ? architectureData.services : [];
    const datastores = Array.isArray(architectureData.datastores) ? architectureData.datastores : [];
    const apis = Array.isArray(architectureData.apis) ? architectureData.apis : [];

    const nodes = [
      ...apis.map((api: any, index: number) => {
        const name = api.name || `API ${index + 1}`;
        return {
          id: `api:${name}`,
          label: name,
          type: 'API',
          description: [api.protocol, api.description].filter(Boolean).join(' · '),
          isApi: true,
        };
      }),
      ...services.map((service: any, index: number) => {
        const name = service.name || `Service ${index + 1}`;
        const normalized = name.toLowerCase();
        return {
          id: `svc:${name}`,
          label: name,
          type: 'Service',
          description: service.responsibility || service.description || '',
          isSecurity: /auth|security|waf|iam/.test(normalized),
        };
      }),
      ...datastores.map((store: any, index: number) => {
        const name = store.name || `Datastore ${index + 1}`;
        return {
          id: `db:${name}`,
          label: name,
          type: 'Datastore',
          description: store.purpose || store.description || '',
          isDatabase: true,
        };
      }),
    ];

    return { nodes, edges: [] };
  }, [architectureData]);

  if (isLoading) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-[#0B1020] rounded-2xl border border-border/40">
        <div className="flex flex-col items-center gap-4 text-primary">
          <Loader2 className="h-8 w-8 animate-spin" />
          <span className="text-xs font-semibold uppercase tracking-widest">Loading architecture…</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-red-900/10 rounded-2xl border border-red-500/20 p-6">
        <span className="text-red-400 font-semibold text-center">{error}</span>
      </div>
    );
  }

  return <ArchitectureCanvas architectureData={canvasData} projectId={projectId} readOnly={readOnly} />;
}
