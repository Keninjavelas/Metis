'use client';

import { useState, useEffect, useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { ArchitectureCanvas, type CanvasEdge, type CanvasNode } from './ArchitectureCanvas';
import { fetchArtifactBlob } from '@/lib/api/artifacts';

interface ArchitectureCanvasLoaderProps {
  artifactId: string;
  projectId?: string;
  readOnly?: boolean;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'into', 'that', 'this', 'service',
  'services', 'layer', 'core', 'main', 'primary', 'platform', 'system',
]);

function tokens(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length > 3 && !STOP_WORDS.has(token)),
  );
}

function overlap(a: Set<string>, b: Set<string>): number {
  let score = 0;
  a.forEach((token) => {
    if (b.has(token)) score += 1;
  });
  return score;
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function providerLabel(value?: string): string {
  const normalized = (value || 'aws').toLowerCase();
  if (normalized.includes('azure')) return 'Azure';
  if (normalized.includes('gcp') || normalized.includes('google')) return 'GCP';
  return 'AWS';
}

function inferEdges(nodes: CanvasNode[]): CanvasEdge[] {
  const apis = nodes.filter((node) => node.kind === 'api');
  const services = nodes.filter((node) => node.kind === 'service' || node.kind === 'security');
  const datastores = nodes.filter((node) => node.kind === 'data');
  const edges: CanvasEdge[] = [];

  apis.forEach((api) => {
    const apiTokens = tokens(`${api.label} ${api.description ?? ''}`);
    const ranked = [...services].sort(
      (a, b) => overlap(apiTokens, tokens(`${b.label} ${b.description ?? ''}`)) -
        overlap(apiTokens, tokens(`${a.label} ${a.description ?? ''}`)),
    );
    if (ranked[0]) {
      edges.push({
        id: `inferred-${api.id}-${ranked[0].id}`,
        source: api.id,
        target: ranked[0].id,
        label: 'routes',
        inferred: true,
      });
    }
  });

  services.forEach((service) => {
    const serviceTokens = tokens(`${service.label} ${service.description ?? ''}`);
    const ranked = [...datastores].sort(
      (a, b) => overlap(serviceTokens, tokens(`${b.label} ${b.description ?? ''}`)) -
        overlap(serviceTokens, tokens(`${a.label} ${a.description ?? ''}`)),
    );
    if (ranked[0]) {
      edges.push({
        id: `inferred-${service.id}-${ranked[0].id}`,
        source: service.id,
        target: ranked[0].id,
        label: 'persists',
        inferred: true,
      });
    }
  });

  return edges;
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
    if (!architectureData) return { nodes: [], edges: [], provider: 'AWS' };

    const services = Array.isArray(architectureData.services) ? architectureData.services : [];
    const datastores = Array.isArray(architectureData.datastores) ? architectureData.datastores : [];
    const apis = Array.isArray(architectureData.apis) ? architectureData.apis : [];
    const provider = providerLabel(architectureData.infrastructure_provider);

    const nodes: CanvasNode[] = [
      ...apis.map((api: any, index: number) => {
        const name = typeof api === 'string' ? api : api.name || `API ${index + 1}`;
        return {
          id: `api:${name}`,
          label: name,
          type: 'API',
          kind: 'api' as const,
          provider,
          description:
            typeof api === 'string'
              ? ''
              : [api.protocol, api.description].filter(Boolean).join(' · '),
        };
      }),
      ...services.map((service: any, index: number) => {
        const name = typeof service === 'string' ? service : service.name || `Service ${index + 1}`;
        const description =
          typeof service === 'string' ? '' : service.responsibility || service.description || '';
        const security = /auth|security|waf|iam|fraud|identity|token/.test(
          `${name} ${description}`.toLowerCase(),
        );
        return {
          id: `svc:${name}`,
          label: name,
          type: security ? 'Security' : 'Service',
          kind: security ? ('security' as const) : ('service' as const),
          provider,
          description,
        };
      }),
      ...datastores.map((store: any, index: number) => {
        const name = typeof store === 'string' ? store : store.name || `Datastore ${index + 1}`;
        return {
          id: `db:${name}`,
          label: name,
          type: 'Datastore',
          kind: 'data' as const,
          provider,
          description:
            typeof store === 'string' ? '' : store.purpose || store.description || '',
        };
      }),
    ];

    const byName = new Map<string, string>();
    nodes.forEach((node) => byName.set(normalize(node.label), node.id));

    const resolve = (value: string): string | undefined => {
      const key = normalize(value);
      if (byName.has(key)) return byName.get(key);
      for (const [name, id] of byName) {
        if (name.includes(key) || key.includes(name)) return id;
      }
      return undefined;
    };

    const declared = Array.isArray(architectureData.connections)
      ? architectureData.connections
      : Array.isArray(architectureData.edges)
        ? architectureData.edges
        : [];

    const seen = new Set<string>();
    const edges: CanvasEdge[] = [];
    declared.forEach((connection: any, index: number) => {
      if (!connection?.source || !connection?.target) return;
      const source = resolve(String(connection.source));
      const target = resolve(String(connection.target));
      if (!source || !target || source === target) return;
      const key = `${source}->${target}`;
      if (seen.has(key)) return;
      seen.add(key);
      edges.push({
        id: `declared-${index}-${source}-${target}`,
        source,
        target,
        label: connection.label || connection.protocol || '',
        inferred: false,
      });
    });

    return {
      nodes,
      edges: edges.length > 0 ? edges : inferEdges(nodes),
      provider,
    };
  }, [architectureData]);

  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-xl border border-border bg-surface">
        <div className="flex flex-col items-center gap-4 text-primary">
          <Loader2 className="h-7 w-7 animate-spin" />
          <span className="text-xs font-medium text-secondary">Loading architecture</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-xl border border-primary/25 bg-primary/[0.04] p-6">
        <span className="max-w-sm text-center text-sm leading-relaxed text-primary">{error}</span>
      </div>
    );
  }

  return (
    <ArchitectureCanvas
      architectureData={canvasData}
      projectId={projectId}
      readOnly={readOnly}
      provider={canvasData.provider}
    />
  );
}
