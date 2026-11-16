'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactFlow, {
  addEdge,
  Background,
  Connection,
  Controls,
  Edge,
  Handle,
  MarkerType,
  MiniMap,
  Node,
  NodeProps,
  Panel,
  Position,
  ReactFlowInstance,
  useEdgesState,
  useNodesState,
} from 'reactflow';
import 'reactflow/dist/style.css';
import {
  Box,
  Cloud,
  Copy,
  Database,
  Download,
  FileCode2,
  Image as ImageIcon,
  Link2,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  Printer,
  Radio,
  RefreshCw,
  Share2,
  Shield,
  Trash2,
  X,
} from 'lucide-react';

import { Button } from '@/components/ui';
import { fetchClient, API_BASE_URL } from '@/lib/api/client';
import { cn } from '@/lib/utils';

export type CanvasNodeKind = 'api' | 'service' | 'security' | 'data';

export type CanvasNode = {
  id: string;
  label: string;
  type: string;
  kind?: CanvasNodeKind;
  provider?: string;
  cost?: number;
  risk?: string;
  description?: string;
  isSecurity?: boolean;
  isDatabase?: boolean;
  isFrontend?: boolean;
  isApi?: boolean;
};

export type CanvasEdge = {
  id?: string;
  source: string;
  target: string;
  label?: string;
  inferred?: boolean;
};

export interface ArchitectureCanvasProps {
  projectId?: string;
  architectureData: {
    nodes: CanvasNode[];
    edges: CanvasEdge[];
    provider?: string;
  };
  provider?: string;
  onNodeClick?: (node: unknown) => void;
  readOnly?: boolean;
  showShareButton?: boolean;
}

const NODE_WIDTH = 260;
const NODE_HEIGHT = 100;
const COLUMN_GAP = 380;
const ROW_GAP = 152;

type Palette = {
  canvas: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  data: string;
  security: string;
  grid: string;
  edge: string;
  labelBg: string;
};

const PALETTE: Palette = {
  canvas: '#11100f',
  surface: '#181613',
  border: '#312c27',
  text: '#f0ebe3',
  muted: '#a59c8f',
  accent: '#ff6c52',
  data: '#5cbf9b',
  security: '#e0a23a',
  grid: '#2a2622',
  edge: '#7a6f61',
  labelBg: 'rgba(17, 15, 14, 0.92)',
};

function kindOf(node: CanvasNode): CanvasNodeKind {
  if (node.kind) return node.kind;
  if (node.isSecurity) return 'security';
  if (node.isDatabase) return 'data';
  if (node.isApi) return 'api';
  return 'service';
}

function kindColor(kind: CanvasNodeKind, palette: Palette): string {
  if (kind === 'api') return palette.accent;
  if (kind === 'security') return palette.security;
  if (kind === 'data') return palette.data;
  return palette.text;
}

function layerLabel(kind: CanvasNodeKind): string {
  if (kind === 'api') return 'Edge';
  if (kind === 'security') return 'Service · control';
  if (kind === 'data') return 'Data';
  return 'Service';
}

function nodeIcon(kind: CanvasNodeKind) {
  if (kind === 'api') return FileCode2;
  if (kind === 'security') return Shield;
  if (kind === 'data') return Database;
  return Box;
}

function layoutNodes(rawNodes: CanvasNode[]): Node[] {
  const columns: Record<CanvasNodeKind, CanvasNode[]> = {
    api: [],
    service: [],
    security: [],
    data: [],
  };
  rawNodes.forEach((node) => columns[kindOf(node)].push(node));

  const positions: Record<string, { x: number; y: number }> = {};
  const place = (list: CanvasNode[], x: number) => {
    list.forEach((node, index) => {
      positions[node.id] = {
        x,
        y: Math.round((index - (list.length - 1) / 2) * ROW_GAP),
      };
    });
  };

  place(columns.api, 0);
  const middle = [...columns.service, ...columns.security];
  place(middle, COLUMN_GAP);
  place(columns.data, COLUMN_GAP * 2);

  const missing = rawNodes.filter((node) => !positions[node.id]);
  place(missing, COLUMN_GAP * 3);

  return rawNodes.map((node) => ({
    id: node.id,
    type: 'metis',
    position: positions[node.id],
    data: node,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
  }));
}

const CustomNode = ({ data, selected }: NodeProps<CanvasNode>) => {
  const kind = kindOf(data);
  const Icon = nodeIcon(kind);
  const provider = data.provider || 'Cloud';

  return (
    <>
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-2 !border-surface !bg-primary"
      />
      <div
        aria-label={`${data.label}, ${data.type}`}
        className={cn(
          'group relative flex h-[100px] w-[260px] cursor-pointer flex-col justify-between rounded-xl border bg-surface px-3.5 py-3 shadow-[0_1px_2px_rgb(24_21_18_/_0.05)] transition-all duration-200',
          'hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-card',
          selected
            ? 'border-primary/60 ring-2 ring-primary/15'
            : 'border-border',
        )}
      >
        <span
          className={cn(
            'absolute inset-y-3 left-0 w-[3px] rounded-r-full',
            kind === 'api' && 'bg-primary',
            kind === 'security' && 'bg-amber-400',
            kind === 'data' && 'bg-accent',
            kind === 'service' && 'bg-foreground/30',
          )}
          aria-hidden
        />
        <div className="flex items-start gap-2.5 pl-1.5">
          <span
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
              kind === 'api' && 'border-primary/20 bg-primary/[0.07] text-primary',
              kind === 'security' && 'border-amber-600/25 bg-amber-500/[0.08] text-amber-400',
              kind === 'data' && 'border-accent/25 bg-accent/[0.08] text-accent',
              kind === 'service' && 'border-border bg-background text-foreground/70',
            )}
          >
            <Icon className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="truncate font-display text-[15px] leading-tight tracking-[-0.01em] text-foreground">
              {data.label}
            </p>
            <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.16em] text-secondary/70">
              {data.type}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-secondary">
            <Cloud className="h-2.5 w-2.5" aria-hidden />
            {provider}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-1.5 pl-1.5">
          <span className="shrink-0 font-mono text-[8px] uppercase tracking-[0.14em] text-secondary/60">
            {layerLabel(kind)}
          </span>
          <span className="line-clamp-1 text-right text-[10px] leading-tight text-secondary/80">
            {data.description || 'No description recorded'}
          </span>
        </div>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-2 !border-surface !bg-primary"
      />
    </>
  );
};

const nodeTypes = { metis: CustomNode };

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function buildSvg(nodes: Node[], edges: Edge[], palette: Palette): string {
  if (nodes.length === 0) return '';
  const minX = Math.min(...nodes.map((node) => node.position.x)) - 56;
  const minY = Math.min(...nodes.map((node) => node.position.y)) - 48;
  const maxX = Math.max(...nodes.map((node) => node.position.x + NODE_WIDTH)) + 56;
  const maxY = Math.max(...nodes.map((node) => node.position.y + NODE_HEIGHT)) + 48;
  const header = 96;
  const width = Math.round(maxX - minX);
  const height = Math.round(maxY - minY + header);

  const placed = new Map<string, { x: number; y: number }>();
  nodes.forEach((node) => {
    placed.set(node.id, {
      x: node.position.x - minX,
      y: node.position.y - minY + header,
    });
  });

  const edgeMarkup = edges
    .map((edge) => {
      const source = placed.get(edge.source);
      const target = placed.get(edge.target);
      if (!source || !target) return '';
      const sx = source.x + NODE_WIDTH;
      const sy = source.y + NODE_HEIGHT / 2;
      const tx = target.x;
      const ty = target.y + NODE_HEIGHT / 2;
      const curve = Math.max(56, Math.abs(tx - sx) * 0.45);
      const d = `M ${sx} ${sy} C ${sx + curve} ${sy}, ${tx - curve} ${ty}, ${tx} ${ty}`;
      const label = String(edge.label || '');
      const labelX = (sx + tx) / 2;
      const labelY = (sy + ty) / 2;
      const labelMarkup = label
        ? `<g><rect x="${labelX - Math.min(60, label.length * 4 + 10)}" y="${labelY - 9}" width="${Math.min(120, label.length * 8 + 20)}" height="18" rx="9" fill="${palette.labelBg}" stroke="${palette.border}"/><text x="${labelX}" y="${labelY + 3}" text-anchor="middle" font-family="'IBM Plex Mono', ui-monospace, monospace" font-size="8" fill="${palette.muted}">${escapeXml(truncate(label, 18))}</text></g>`
        : '';
      return `<path d="${d}" fill="none" stroke="${palette.edge}" stroke-width="1.25" stroke-dasharray="${edge.data?.inferred ? '4 4' : '0'}" marker-end="url(#arrow)"/>${labelMarkup}`;
    })
    .join('');

  const nodeMarkup = nodes
    .map((node) => {
      const position = placed.get(node.id)!;
      const data = node.data as CanvasNode;
      const kind = kindOf(data);
      const color = kindColor(kind, palette);
      const provider = data.provider || 'Cloud';
      return `<g transform="translate(${position.x}, ${position.y})">
        <rect width="${NODE_WIDTH}" height="${NODE_HEIGHT}" rx="12" fill="${palette.surface}" stroke="${palette.border}"/>
        <rect x="0" y="12" width="3" height="${NODE_HEIGHT - 24}" rx="1.5" fill="${color}"/>
        <rect x="16" y="18" width="30" height="30" rx="8" fill="${color}" fill-opacity="0.09" stroke="${color}" stroke-opacity="0.25"/>
        <text x="31" y="37" text-anchor="middle" font-family="'IBM Plex Mono', ui-monospace, monospace" font-size="8" font-weight="600" fill="${color}">${escapeXml(kind === 'data' ? 'DB' : kind === 'api' ? 'API' : kind === 'security' ? 'SEC' : 'SVC')}</text>
        <text x="55" y="33" font-family="Fraunces, Georgia, serif" font-size="15" fill="${palette.text}">${escapeXml(truncate(data.label, 27))}</text>
        <text x="55" y="47" font-family="'IBM Plex Mono', ui-monospace, monospace" font-size="7.5" letter-spacing="1.4" fill="${palette.muted}">${escapeXml(data.type.toUpperCase())}</text>
        <text x="${NODE_WIDTH - 14}" y="30" text-anchor="end" font-family="'IBM Plex Mono', ui-monospace, monospace" font-size="7.5" letter-spacing="1" fill="${palette.muted}">${escapeXml(provider.toUpperCase())}</text>
        <line x1="16" y1="66" x2="${NODE_WIDTH - 16}" y2="66" stroke="${palette.border}"/>
        <text x="16" y="84" font-family="'IBM Plex Mono', ui-monospace, monospace" font-size="7.5" letter-spacing="1" fill="${palette.muted}">${escapeXml(layerLabel(kind).toUpperCase())}</text>
        <text x="${NODE_WIDTH - 16}" y="84" text-anchor="end" font-family="'IBM Plex Mono', ui-monospace, monospace" font-size="7.5" fill="${palette.muted}">${escapeXml(truncate(data.description || 'No description recorded', 38))}</text>
      </g>`;
    })
    .join('');

  const generated = new Date().toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse">
      <circle cx="1" cy="1" r="1" fill="${palette.grid}"/>
    </pattern>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="${palette.edge}"/>
    </marker>
  </defs>
  <rect width="${width}" height="${height}" fill="${palette.canvas}"/>
  <rect y="${header}" width="${width}" height="${height - header}" fill="url(#dots)"/>
  <text x="48" y="44" font-family="Fraunces, Georgia, serif" font-size="26" fill="${palette.text}">Architecture map</text>
  <text x="48" y="66" font-family="'IBM Plex Mono', ui-monospace, monospace" font-size="9" letter-spacing="1.4" fill="${palette.muted}">METIS · ${nodes.length} NODES · ${edges.length} LINKS · ${escapeXml(generated.toUpperCase())}</text>
  <line x1="0" y1="${header - 1}" x2="${width}" y2="${header - 1}" stroke="${palette.border}"/>
  ${edgeMarkup}
  ${nodeMarkup}
</svg>`;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeBase(projectId: string): string {
  return projectId.replace(/[^a-z0-9-]+/gi, '-').toLowerCase().slice(0, 48) || 'architecture';
}

function buildDrawioXml(nodes: Node[], edges: Edge[], palette: Palette): string {
  const index = new Map(nodes.map((node, position) => [node.id, position]));
  const cells = nodes
    .map((node, position) => {
      const data = node.data as CanvasNode;
      return `<mxCell id="n${position}" value="${escapeXml(data.label)}" style="rounded=1;whiteSpace=wrap;html=1;fillColor=${palette.surface};strokeColor=${palette.border};fontColor=${palette.text};verticalAlign=middle;spacing=12;strokeWidth=1;fill=${palette.surface};" vertex="1" parent="1"><mxGeometry x="${Math.round(node.position.x)}" y="${Math.round(node.position.y)}" width="${NODE_WIDTH}" height="${NODE_HEIGHT}" as="geometry"/></mxCell>`;
    })
    .join('');
  const edgeCells = edges
    .map((edge, position) => {
      const source = index.get(edge.source);
      const target = index.get(edge.target);
      if (source === undefined || target === undefined) return '';
      const label = edge.label ? ` value="${escapeXml(String(edge.label))}"` : '';
      return `<mxCell id="e${position}"${label} style="edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;strokeColor=${palette.edge};fontColor=${palette.muted};fontSize=10;dashed=${edge.data?.inferred ? '1' : '0'};" edge="1" parent="1" source="n${source}" target="n${target}"><mxGeometry relative="1" as="geometry"/></mxCell>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<mxfile host="app.diagrams.net" modified="${new Date().toISOString()}" agent="Metis" version="24.0.0">
  <diagram id="metis-architecture" name="Architecture"><mxGraphModel dx="1400" dy="900" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1600" pageHeight="1000" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells}${edgeCells}</root></mxGraphModel></diagram>
</mxfile>`;
}

type InspectorConnection = {
  id: string;
  direction: 'in' | 'out';
  label: string;
  otherLabel: string;
  otherId: string;
  inferred: boolean;
};

export function ArchitectureCanvas({
  projectId = 'default-project',
  architectureData,
  provider,
  onNodeClick,
  readOnly = false,
  showShareButton = true,
}: ArchitectureCanvasProps) {
  const palette = PALETTE;
  const containerRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<ReactFlowInstance | null>(null);

  const initialNodes = useMemo<Node[]>(() => layoutNodes(architectureData.nodes), [architectureData.nodes]);
  const initialEdges = useMemo<Edge[]>(
    () =>
      architectureData.edges.map((edge, index) => ({
        id: edge.id || `e-${edge.source}-${edge.target}-${index}`,
        source: edge.source,
        target: edge.target,
        label: edge.label || undefined,
        labelStyle: {
          fontSize: 9,
          fill: palette.muted,
          fontFamily: 'IBM Plex Mono, monospace',
          letterSpacing: '0.08em',
        },
        labelBgStyle: { fill: palette.labelBg, fillOpacity: 1 },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 8,
        style: {
          stroke: palette.edge,
          strokeWidth: 1.35,
          strokeDasharray: edge.inferred ? '5 5' : undefined,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 14,
          height: 14,
          color: palette.edge,
        },
        data: { inferred: !!edge.inferred },
      })),
    [architectureData.edges, palette],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [fallbackFullscreen, setFallbackFullscreen] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [recalculating, setRecalculating] = useState(false);
  const [recalcSummary, setRecalcSummary] = useState<{
    monthly_cost: number;
    terraform_valid: boolean;
    validation_mode: string;
    provider: string;
  } | null>(null);
  const [activeUsers, setActiveUsers] = useState<Array<{ id: string; name: string; color: string }>>([
    { id: 'local', name: 'You', color: palette.accent },
  ]);
  const wsRef = useRef<WebSocket | null>(null);

  const sendCollabMessage = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const makeEdgeStyle = useCallback(
    (inferred = false) => ({
      style: {
        stroke: palette.edge,
        strokeWidth: 1.35,
        strokeDasharray: inferred ? '5 5' : undefined,
      },
      markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: palette.edge },
    }),
    [palette.edge],
  );

  const onConnect = useCallback(
    (params: Connection) => {
      if (readOnly || !params.source || !params.target) return;
      const edgeId = `e-${params.source}-${params.target}-${Date.now()}`;
      const newEdge: Edge = {
        id: edgeId,
        source: params.source,
        target: params.target,
        sourceHandle: params.sourceHandle,
        targetHandle: params.targetHandle,
        ...makeEdgeStyle(false),
        data: { inferred: false },
      };
      setEdges((current) => addEdge(newEdge, current));
      sendCollabMessage({
        type: 'edge_update',
        action: 'add',
        edge: {
          id: edgeId,
          source: params.source,
          target: params.target,
        },
      });
    },
    [makeEdgeStyle, readOnly, sendCollabMessage, setEdges],
  );

  useEffect(() => {
    setNodes(initialNodes);
    setEdges(initialEdges);
    setSelectedId(null);
  }, [initialEdges, initialNodes, setEdges, setNodes]);

  useEffect(() => {
    setActiveUsers((current) =>
      current.map((user) => (user.id === 'local' ? { ...user, color: palette.accent } : user)),
    );
  }, [palette.accent]);

  useEffect(() => {
    const onFullscreenChange = () => setIsNativeFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (fallbackFullscreen) setFallbackFullscreen(false);
      setExportOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fallbackFullscreen]);

  useEffect(() => {
    if (!exportNotice) return;
    const timer = window.setTimeout(() => setExportNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [exportNotice]);

  useEffect(() => {
    if (readOnly || !projectId) {
      setIsConnected(false);
      return;
    }

    let cancelled = false;
    let socket: WebSocket | null = null;

    const connect = async () => {
      try {
        // WebSocket handshakes cannot carry Authorization; exchange for a ticket.
        const { ticket } = await fetchClient(`/ws/collab/${projectId}/ticket`, { method: 'POST' });
        if (cancelled) return;

        const wsUrl = `${API_BASE_URL.replace(/^http/, 'ws')}/ws/collab/${projectId}?ticket=${encodeURIComponent(ticket)}`;
        socket = new WebSocket(wsUrl);
        wsRef.current = socket;

        socket.onopen = () => {
          setIsConnected(true);
          socket?.send(JSON.stringify({ type: 'join', user: { color: palette.accent } }));
        };

        socket.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'presence_update' && Array.isArray(msg.users)) {
              setActiveUsers([
                { id: 'local', name: 'You', color: palette.accent },
                ...msg.users.filter((user: { id: string }) => user.id !== 'local'),
              ]);
            } else if (msg.type === 'node_update' && msg.node) {
              setNodes((current) =>
                current.map((node) =>
                  node.id === msg.node.id ? { ...node, position: msg.node.position } : node,
                ),
              );
            } else if (msg.type === 'edge_update' && msg.edge) {
              if (msg.action === 'remove' && msg.edge.id) {
                setEdges((current) => current.filter((edge) => edge.id !== msg.edge.id));
              } else if (msg.edge.source && msg.edge.target) {
                setEdges((current) =>
                  addEdge(
                    {
                      id: msg.edge.id || `e-${msg.edge.source}-${msg.edge.target}`,
                      source: msg.edge.source,
                      target: msg.edge.target,
                      ...makeEdgeStyle(false),
                      data: { inferred: false },
                    },
                    current,
                  ),
                );
              }
            } else if (msg.type === 'topology_mutation') {
              if (msg.action === 'add_node' && msg.node) {
                setNodes((current) =>
                  current.some((n) => n.id === msg.node.id) ? current : [...current, msg.node],
                );
              } else if (msg.action === 'delete_node' && msg.nodeId) {
                setNodes((current) => current.filter((n) => n.id !== msg.nodeId));
                setEdges((current) =>
                  current.filter((e) => e.source !== msg.nodeId && e.target !== msg.nodeId),
                );
              } else if (msg.action === 'delete_edges' && Array.isArray(msg.edgeIds)) {
                const doomed = new Set(msg.edgeIds as string[]);
                setEdges((current) => current.filter((e) => !doomed.has(e.id)));
              }
            }
          } catch {
            // ignore malformed events
          }
        };

        socket.onclose = () => setIsConnected(false);
        socket.onerror = () => setIsConnected(false);
      } catch {
        if (!cancelled) setIsConnected(false);
      }
    };

    void connect();

    return () => {
      cancelled = true;
      socket?.close();
      wsRef.current = null;
    };
  }, [makeEdgeStyle, palette.accent, projectId, readOnly, setEdges, setNodes]);

  const handleNodesChange = useCallback(
    (changes: Parameters<typeof onNodesChange>[0]) => {
      onNodesChange(changes);
      if (readOnly) return;
      changes.forEach((change) => {
        if (change.type === 'position' && change.position && change.id) {
          sendCollabMessage({ type: 'node_update', node: { id: change.id, position: change.position } });
        } else if (change.type === 'remove' && change.id) {
          sendCollabMessage({ type: 'topology_mutation', action: 'delete_node', nodeId: change.id });
        }
      });
    },
    [onNodesChange, readOnly, sendCollabMessage],
  );

  const handleEdgesChange = useCallback(
    (changes: Parameters<typeof onEdgesChange>[0]) => {
      onEdgesChange(changes);
      if (readOnly) return;
      const removedIds = changes.filter((c) => c.type === 'remove').map((c) => c.id);
      if (removedIds.length > 0) {
        sendCollabMessage({ type: 'topology_mutation', action: 'delete_edges', edgeIds: removedIds });
      }
    },
    [onEdgesChange, readOnly, sendCollabMessage],
  );

  const providerLabel = provider || architectureData.provider || 'Cloud';

  const handleAddNode = useCallback(() => {
    if (readOnly) return;
    const idx = nodes.length + 1;
    const nodeId = `custom-svc-${Date.now()}`;
    const newNode: Node = {
      id: nodeId,
      type: 'metis',
      position: {
        x: COLUMN_GAP + ((idx % 3) - 1) * 60,
        y: 120 + (idx % 4) * 70,
      },
      data: {
        id: nodeId,
        label: `Custom Service ${idx}`,
        type: 'microservice',
        kind: 'service',
        provider: providerLabel,
        description: 'Added interactively on canvas',
      } satisfies CanvasNode,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    };
    setNodes((current) => [...current, newNode]);
    setSelectedId(nodeId);
    sendCollabMessage({ type: 'topology_mutation', action: 'add_node', node: newNode });
  }, [nodes.length, providerLabel, readOnly, sendCollabMessage, setNodes]);

  const handleDeleteSelected = useCallback(() => {
    if (readOnly || !selectedId) return;
    setNodes((current) => current.filter((n) => n.id !== selectedId));
    setEdges((current) => current.filter((e) => e.source !== selectedId && e.target !== selectedId));
    sendCollabMessage({ type: 'topology_mutation', action: 'delete_node', nodeId: selectedId });
    setSelectedId(null);
  }, [readOnly, selectedId, sendCollabMessage, setEdges, setNodes]);

  const handleRecalculateTopology = useCallback(async () => {
    if (readOnly || !projectId || recalculating) return;
    setRecalculating(true);
    try {
      const result = await fetchClient(`/projects/${projectId}/topology/recalculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: (provider || architectureData.provider || '').toLowerCase() || undefined,
          nodes: nodes.map((n) => {
            const data = n.data as CanvasNode;
            return {
              id: n.id,
              label: data.label,
              type: data.type,
              kind: data.kind,
              provider: data.provider,
              description: data.description,
              isDatabase: data.isDatabase,
              isApi: data.isApi,
              isSecurity: data.isSecurity,
            };
          }),
          edges: edges.map((e) => ({
            id: e.id,
            source: e.source,
            target: e.target,
            label: typeof e.label === 'string' ? e.label : undefined,
          })),
        }),
      });
      setRecalcSummary({
        monthly_cost: result.monthly_cost,
        terraform_valid: Boolean(result.terraform_valid),
        validation_mode: result.validation_mode || 'static',
        provider: result.provider || providerLabel,
      });
      setExportNotice(
        `Recalculated (${result.provider?.toUpperCase() || providerLabel}): $${result.monthly_cost}/mo · Terraform ${result.terraform_valid ? 'valid' : 'needs review'} (${result.validation_mode})`,
      );
    } catch {
      setExportNotice('Could not recalculate topology — check API connection.');
    } finally {
      setRecalculating(false);
    }
  }, [architectureData.provider, edges, nodes, projectId, provider, providerLabel, readOnly, recalculating]);

  const handleShare = useCallback(async () => {
    if (!projectId) return;
    const token =
      typeof window !== 'undefined'
        ? JSON.parse(localStorage.getItem('metis_auth') || '{}')?.access_token
        : null;
    const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/snapshot`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) return;
    const data = await response.json();
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    setShareUrl(`${origin}${data.snapshot_url}`);
  }, [projectId]);

  const toggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => undefined);
      return;
    }
    if (fallbackFullscreen) {
      setFallbackFullscreen(false);
      return;
    }
    try {
      await containerRef.current?.requestFullscreen();
    } catch {
      setFallbackFullscreen(true);
    }
  }, [fallbackFullscreen]);

  const closeOverlays = useCallback(() => {
    setSelectedId(null);
    setExportOpen(false);
  }, []);

  const selectedNode = nodes.find((node) => node.id === selectedId) || null;
  const selectedData = selectedNode?.data as CanvasNode | undefined;
  const nodeById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);

  const inspectorConnections = useMemo<InspectorConnection[]>(() => {
    if (!selectedId) return [];
    return edges
      .filter((edge) => edge.source === selectedId || edge.target === selectedId)
      .map((edge) => {
        const outgoing = edge.source === selectedId;
        const otherId = outgoing ? edge.target : edge.source;
        const other = nodeById.get(otherId);
        return {
          id: edge.id,
          direction: outgoing ? 'out' : 'in',
          label: String(edge.label || (edge.data?.inferred ? 'structural' : 'link')),
          otherLabel: (other?.data as CanvasNode | undefined)?.label || otherId,
          otherId,
          inferred: Boolean(edge.data?.inferred),
        };
      });
  }, [edges, nodeById, selectedId]);

  const focusNode = useCallback((nodeId: string) => {
    const node = nodeById.get(nodeId);
    if (!node || !instanceRef.current) return;
    instanceRef.current.setCenter(
      node.position.x + NODE_WIDTH / 2,
      node.position.y + NODE_HEIGHT / 2,
      { zoom: 1.1, duration: 500 },
    );
    setSelectedId(nodeId);
  }, [nodeById]);

  const fitView = useCallback(() => {
    instanceRef.current?.fitView({ padding: 0.18, duration: 450 });
  }, []);

  const baseName = safeBase(projectId);

  const handleSvgExport = useCallback(() => {
    const svg = buildSvg(nodes, edges, palette);
    if (!svg) return;
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${baseName}-architecture.svg`);
    setExportOpen(false);
    setExportNotice('SVG downloaded.');
  }, [baseName, edges, nodes, palette]);

  const handlePngExport = useCallback(() => {
    const svg = buildSvg(nodes, edges, palette);
    if (!svg) return;
    const width = Number(svg.match(/width="(\d+)"/)?.[1] || 1200);
    const height = Number(svg.match(/height="(\d+)"/)?.[1] || 800);
    const image = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    image.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.fillStyle = palette.canvas;
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(image, 0, 0, width, height);
        canvas.toBlob((blob) => {
          if (blob) {
            downloadBlob(blob, `${baseName}-architecture.png`);
            setExportNotice('PNG downloaded at 2×.');
          }
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setExportNotice('PNG export failed; try the SVG export.');
    };
    image.src = url;
    setExportOpen(false);
  }, [baseName, edges, nodes, palette]);

  const handleDrawioExport = useCallback(() => {
    const xml = buildDrawioXml(nodes, edges, palette);
    downloadBlob(new Blob([xml], { type: 'application/xml;charset=utf-8' }), `${baseName}-architecture.drawio`);
    setExportOpen(false);
    setExportNotice('Draw.io file downloaded.');
  }, [baseName, edges, nodes, palette]);

  const handlePrintExport = useCallback(() => {
    const svg = buildSvg(nodes, edges, palette);
    if (!svg) return;
    const printWindow = window.open('', '_blank', 'noopener,noreferrer');
    setExportOpen(false);
    if (!printWindow) {
      downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${baseName}-architecture.svg`);
      setExportNotice('Print window blocked; SVG downloaded instead.');
      return;
    }
    printWindow.document.open();
    printWindow.document.write(
      `<!doctype html><html><head><title>${escapeXml(baseName)} architecture</title><style>@page{size:landscape;margin:12mm}html,body{margin:0;padding:0;background:#fff}svg{width:100%;height:auto;display:block}</style></head><body>${svg}</body></html>`,
    );
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => printWindow.print(), 350);
    setExportNotice('Print dialog opened — choose Save as PDF.');
  }, [baseName, edges, nodes, palette]);

  if (architectureData.nodes.length === 0) {
    return (
      <div className="flex h-full min-h-[320px] w-full items-center justify-center rounded-xl border border-dashed border-border bg-surface">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-secondary/60">
          00 / No architecture on file
        </span>
      </div>
    );
  }

  return (
    <>
      <div
        ref={containerRef}
        data-testid="architecture-canvas"
        className={cn(
          'metis-canvas relative h-full min-h-[440px] w-full overflow-hidden rounded-xl border border-border bg-background',
          fallbackFullscreen && 'fixed inset-0 z-[120] rounded-none border-0',
        )}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onInit={(instance) => {
            instanceRef.current = instance;
            setZoom(instance.getZoom());
          }}
          onMove={(_, viewport) => setZoom(viewport.zoom)}
          onNodesChange={handleNodesChange}
          onEdgesChange={handleEdgesChange}
          onConnect={onConnect}
          onNodeClick={(_, node) => {
            setSelectedId(node.id);
            onNodeClick?.(node);
            setExportOpen(false);
          }}
          onPaneClick={closeOverlays}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.18 }}
          minZoom={0.2}
          maxZoom={2.2}
          nodesDraggable={!readOnly}
          nodesConnectable={!readOnly}
          elementsSelectable
          zoomOnScroll
          panOnDrag
          selectionOnDrag={!readOnly}
          style={{ background: palette.canvas }}
          attributionPosition="bottom-right"
        >
          <Background color={palette.grid} gap={28} size={1} />
          <Controls
            showInteractive={!readOnly}
            position="bottom-left"
            className="metis-controls"
          />
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            ariaLabel="Architecture minimap"
            maskColor="rgba(8,7,6,0.7)"
            nodeColor={(node) => kindColor(kindOf(node.data as CanvasNode), palette)}
            nodeStrokeColor={palette.border}
            nodeBorderRadius={3}
            style={{ bottom: 26 }}
            className="metis-minimap"
          />

          <Panel position="top-left" className="!m-3">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface/95 px-3 py-2 shadow-sm backdrop-blur">
              <span className="eyebrow hidden sm:inline">Topology</span>
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-secondary/70">
                {nodes.length} nodes · {edges.length} links
              </span>
              <span className="inline-flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-secondary">
                <Cloud className="h-2.5 w-2.5" aria-hidden />
                {providerLabel}
              </span>
              {readOnly ? (
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-secondary/60">
                  Snapshot
                </span>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 gap-1 px-2 font-mono text-[9px] uppercase tracking-[0.1em]"
                    onClick={handleAddNode}
                  >
                    <Plus className="h-3 w-3" />
                    Add node
                  </Button>
                  {selectedId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 gap-1 px-2 font-mono text-[9px] uppercase tracking-[0.1em] text-primary"
                      onClick={handleDeleteSelected}
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </Button>
                  )}
                  {projectId && projectId !== 'default-project' && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={recalculating}
                      className="h-7 gap-1.5 px-2.5 font-mono text-[9px] uppercase tracking-[0.1em]"
                      onClick={() => void handleRecalculateTopology()}
                    >
                      {recalculating ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      Recalculate & Re-Validate
                    </Button>
                  )}
                  {recalcSummary && (
                    <span className="hidden rounded border border-accent/30 bg-accent/10 px-1.5 py-0.5 font-mono text-[8.5px] text-accent xl:inline">
                      ${recalcSummary.monthly_cost}/mo · TF {recalcSummary.terraform_valid ? 'Valid' : 'Issues'}
                    </span>
                  )}
                  {showShareButton && projectId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 gap-1.5 px-2 font-mono text-[9px] uppercase tracking-[0.12em]"
                      onClick={handleShare}
                    >
                      <Share2 className="h-3 w-3" />
                      Share
                    </Button>
                  )}
                </>
              )}
            </div>
          </Panel>

          <Panel position="top-right" className="!m-3">
            <div className="relative flex items-center gap-1.5 rounded-xl border border-border bg-surface/95 px-2 py-1.5 shadow-sm backdrop-blur">
              <div className="hidden items-center gap-1.5 pr-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-secondary sm:flex">
                <Radio
                  className={cn(
                    'h-3 w-3',
                    readOnly ? 'text-secondary/50' : isConnected ? 'text-accent' : 'text-amber-400',
                  )}
                />
                <span>{readOnly ? 'Read only' : isConnected ? 'Live' : 'Offline'}</span>
              </div>
              {!readOnly && (
                <div className="hidden items-center -space-x-1.5 pr-1.5 sm:flex">
                  {activeUsers.slice(0, 4).map((user, index) => (
                    <div
                      key={user.id || index}
                      title={user.name}
                      className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface text-[9px] font-bold text-white"
                      style={{ backgroundColor: user.color || palette.accent }}
                    >
                      {user.name.charAt(0).toUpperCase()}
                    </div>
                  ))}
                </div>
              )}
              <span className="hidden min-w-[38px] text-right font-mono text-[9px] tabular-nums text-secondary md:inline">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setExportOpen((open) => !open)}
                aria-label="Export architecture"
                aria-expanded={exportOpen}
                aria-haspopup="menu"
                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border bg-surface px-2 font-mono text-[9px] uppercase tracking-[0.1em] text-secondary transition-colors hover:border-foreground/25 hover:text-foreground"
              >
                <Download className="h-3 w-3" />
                <span className="hidden sm:inline">Export</span>
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isNativeFullscreen || fallbackFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                aria-pressed={isNativeFullscreen || fallbackFullscreen}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-secondary transition-colors hover:border-foreground/25 hover:text-foreground"
              >
                {isNativeFullscreen || fallbackFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>

              {exportOpen && (
                <div
                  role="menu"
                  aria-label="Export architecture"
                  className="absolute right-0 top-[calc(100%+8px)] z-30 w-64 overflow-hidden rounded-xl border border-border bg-surface shadow-plate"
                >
                  <div className="border-b border-border px-3 py-2">
                    <p className="eyebrow">Export topology</p>
                  </div>
                  <ExportItem icon={ImageIcon} title="PNG image" hint="2× raster, presentation ready" onClick={handlePngExport} />
                  <ExportItem icon={FileCode2} title="SVG vector" hint="Infinite zoom, editable" onClick={handleSvgExport} />
                  <ExportItem icon={Link2} title="Draw.io file" hint="Import into diagrams.net" onClick={handleDrawioExport} />
                  <ExportItem icon={Printer} title="Print / PDF" hint="Landscape print dialog" onClick={handlePrintExport} />
                </div>
              )}
            </div>
          </Panel>

          <Panel position="bottom-center" className="!mb-3 hidden lg:block">
            <div className="flex items-center gap-4 rounded-full border border-border bg-surface/90 px-4 py-1.5 shadow-sm backdrop-blur">
              {(
                [
                  ['Edge', 'bg-primary'],
                  ['Service', 'bg-foreground/30'],
                  ['Control', 'bg-amber-400'],
                  ['Data', 'bg-accent'],
                ] as const
              ).map(([label, dot]) => (
                <span key={label} className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-secondary/75">
                  <span className={cn('h-1.5 w-1.5 rounded-full', dot)} aria-hidden />
                  {label}
                </span>
              ))}
              {edges.some((edge) => edge.data?.inferred) && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-secondary/50">
                  <span className="h-px w-4 border-t border-dashed border-secondary/60" aria-hidden />
                  Inferred
                </span>
              )}
            </div>
          </Panel>
        </ReactFlow>

        {selectedData && (
          <aside
            aria-label={`${selectedData.label} details`}
            className="absolute inset-x-3 bottom-3 z-20 max-h-[46%] overflow-y-auto rounded-xl border border-border bg-surface/98 shadow-plate backdrop-blur sm:inset-x-auto sm:right-3 sm:top-[64px] sm:bottom-auto sm:max-h-[calc(100%-80px)] sm:w-[300px] custom-scrollbar"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <p className="eyebrow">{selectedData.type}</p>
                <h3 className="mt-1 truncate font-display text-xl leading-tight text-foreground">
                  {selectedData.label}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close node details"
                className="rounded-lg border border-border bg-surface p-1.5 text-secondary transition-colors hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-4 px-4 py-3.5">
              <p className="text-[12px] leading-relaxed text-secondary">
                {selectedData.description || 'No description recorded for this node.'}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="tag inline-flex items-center gap-1">
                  <Cloud className="h-3 w-3" aria-hidden />
                  {selectedData.provider || providerLabel}
                </span>
                <span className="tag">{layerLabel(kindOf(selectedData))}</span>
                {selectedData.risk && <span className="tag">{selectedData.risk} risk</span>}
                {selectedData.cost != null && <span className="tag">${selectedData.cost}/mo</span>}
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="eyebrow">Links</p>
                  <span className="font-mono text-[9px] text-secondary/60">{inspectorConnections.length}</span>
                </div>
                {inspectorConnections.length ? (
                  <ul className="space-y-1.5">
                    {inspectorConnections.map((connection) => (
                      <li key={connection.id}>
                        <button
                          type="button"
                          onClick={() => focusNode(connection.otherId)}
                          className="flex w-full items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-2 text-left transition-colors hover:border-primary/35 hover:bg-primary/[0.04]"
                        >
                          <span className="font-mono text-[10px] text-secondary/60">
                            {connection.direction === 'out' ? '→' : '←'}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[11.5px] font-medium text-foreground">
                            {connection.otherLabel}
                          </span>
                          <span className="max-w-[84px] truncate font-mono text-[8px] uppercase tracking-[0.08em] text-secondary/60">
                            {connection.inferred ? 'inferred' : connection.label}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-secondary/70">No declared links for this node.</p>
                )}
              </div>

              <div className="flex gap-2 border-t border-border pt-3">
                <Button size="sm" variant="outline" className="flex-1" onClick={() => focusNode(selectedData.id)}>
                  Focus
                </Button>
                <Button size="sm" variant="ghost" className="flex-1" onClick={fitView}>
                  Fit all
                </Button>
              </div>
            </div>
          </aside>
        )}

        {exportNotice && (
          <div
            role="status"
            className="pointer-events-none absolute bottom-16 left-1/2 z-30 -translate-x-1/2 rounded-full border border-border bg-foreground px-4 py-2 text-[11px] font-medium text-background shadow-lg"
          >
            {exportNotice}
          </div>
        )}
      </div>

      {shareUrl && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-plate">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <h3 className="font-display text-2xl leading-tight text-foreground">Public snapshot created</h3>
              <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-secondary/60">Share / 001</span>
            </div>
            <p className="text-sm leading-relaxed text-secondary">
              Anyone with this link can view the architecture without signing in.
            </p>
            <div className="break-all rounded-xl border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-secondary">
              {shareUrl}
            </div>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setShareUrl(null)}>
                Close
              </Button>
              <Button
                onClick={async () => {
                  await navigator.clipboard.writeText(shareUrl);
                }}
                className="gap-2"
              >
                <Copy className="h-4 w-4" />
                Copy link
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ExportItem({
  icon: Icon,
  title,
  hint,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex w-full items-center gap-3 border-b border-border/70 px-3 py-2.5 text-left transition-colors last:border-b-0 hover:bg-background"
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-secondary">
        <Icon className="h-3.5 w-3.5" />
      </span>
      <span className="min-w-0">
        <span className="block text-[12px] font-medium text-foreground">{title}</span>
        <span className="block truncate text-[10px] text-secondary">{hint}</span>
      </span>
    </button>
  );
}
