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
      <div className="flex h-full w-full items-center justify-center border border-[#2e2a25] bg-[#0b0a09]">
        <div className="flex flex-col items-center gap-4 text-[#ff5e46]">
          <Loader2 className="h-7 w-7 animate-spin" />
          <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#9b9284]">
            Loading architecture
          </span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full w-full items-center justify-center border border-[#ff5e46]/30 bg-[#1e0f0d] p-6">
        <span className="max-w-sm text-center font-mono text-xs leading-relaxed text-[#ff8a76]">{error}</span>
      </div>
    );
  }

  return <ArchitectureCanvas architectureData={canvasData} projectId={projectId} readOnly={readOnly} />;
}
