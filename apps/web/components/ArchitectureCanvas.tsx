'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactFlow, {
  addEdge,
  Background,
  Connection,
  Controls,
  Edge,
  Handle,
  MiniMap,
  Node,
  Panel,
  Position,
  useEdgesState,
  useNodesState,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { Box, Copy, Database, FileCode2, LayoutTemplate, Radio, Share2, Shield } from 'lucide-react';

import { Button } from '@/components/ui';
import { fetchClient, API_BASE_URL } from '@/lib/api/client';
import { cn } from '@/lib/utils';

type CanvasNode = {
  id: string;
  label: string;
  type: string;
  cost?: number;
  risk?: string;
  description?: string;
  isSecurity?: boolean;
  isDatabase?: boolean;
  isFrontend?: boolean;
  isApi?: boolean;
};

export interface ArchitectureCanvasProps {
  projectId?: string;
  architectureData: {
    nodes: CanvasNode[];
    edges: Array<{ source: string; target: string; label?: string }>;
  };
  onNodeClick?: (node: unknown) => void;
  readOnly?: boolean;
  showShareButton?: boolean;
}

const CustomNode = ({ data }: { data: CanvasNode & { onClick?: (data: CanvasNode) => void } }) => {
  const [isHovered, setIsHovered] = useState(false);
  const Icon = data.isSecurity
    ? Shield
    : data.isDatabase
      ? Database
      : data.isFrontend
        ? LayoutTemplate
        : data.isApi
          ? FileCode2
          : Box;

  return (
    <>
      <Handle type="target" position={Position.Left} className="h-2 w-2 bg-primary" />
      <div
        className={cn(
          'relative w-64 cursor-pointer rounded-2xl border-2 px-4 py-3 shadow-xl transition-all duration-300 backdrop-blur-md',
          data.isSecurity
            ? 'border-red-500/50 bg-red-500/10 dark:bg-red-900/30'
            : data.isDatabase
              ? 'border-blue-500/50 bg-blue-500/10 dark:bg-blue-900/30'
              : 'border-primary/30 bg-white/80 dark:bg-slate-800/80',
          isHovered && 'scale-105 border-primary shadow-2xl shadow-primary/20'
        )}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={() => data.onClick?.(data)}
      >
        <div className="mb-2 flex items-center gap-3">
          <div
            className={cn(
              'rounded-xl p-2',
              data.isSecurity ? 'bg-red-500/20 text-red-500' : data.isDatabase ? 'bg-blue-500/20 text-blue-500' : 'bg-primary/20 text-primary'
            )}
          >
            <Icon className="h-4 w-4" />
          </div>
          <div className="line-clamp-1 text-sm font-bold tracking-tight">{data.label}</div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-border/50 pt-3 text-[10px] font-black uppercase tracking-widest text-secondary/70">
          <span>{data.type || 'Service'}</span>
        </div>

        {isHovered && (data.description || data.cost != null || data.risk) && (
          <div className="absolute left-1/2 top-full z-50 mt-4 w-72 -translate-x-1/2 animate-in rounded-xl border border-white/10 bg-black p-4 text-xs text-white shadow-2xl fade-in slide-in-from-top-2">
            {data.description && (
              <p className="mb-3 font-medium leading-relaxed text-gray-300">{data.description}</p>
            )}
            {(data.cost != null || data.risk) && (
              <div className="flex items-center gap-4 border-t border-white/10 pt-3">
                {data.cost != null && (
                  <div>
                    <span className="mb-0.5 block text-[9px] uppercase tracking-widest text-gray-500">Est. Cost</span>
                    <span className="font-mono font-bold text-green-400">${data.cost}/mo</span>
                  </div>
                )}
                {data.risk && (
                  <div>
                    <span className="mb-0.5 block text-[9px] uppercase tracking-widest text-gray-500">Risk Level</span>
                    <span
                      className={cn(
                        'font-mono font-bold',
                        data.risk === 'High' ? 'text-red-400' : data.risk === 'Medium' ? 'text-yellow-400' : 'text-blue-400'
                      )}
                    >
                      {data.risk}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="h-2 w-2 bg-primary" />
    </>
  );
};

const nodeTypes = { custom: CustomNode };

export function ArchitectureCanvas({
  projectId = 'default-project',
  architectureData,
  onNodeClick,
  readOnly = false,
  showShareButton = true,
}: ArchitectureCanvasProps) {
  const initialNodes: Node[] = useMemo(
    () =>
      architectureData.nodes.map((node, index) => ({
        id: node.id,
        type: 'custom',
        position: {
          x: 100 + (index % 3) * 350,
          y: 100 + Math.floor(index / 3) * 200,
        },
        data: { ...node, onClick: onNodeClick },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
      })),
    [architectureData, onNodeClick]
  );

  const initialEdges: Edge[] = useMemo(
    () =>
      architectureData.edges.map((edge) => ({
        id: `e-${edge.source}-${edge.target}`,
        source: edge.source,
        target: edge.target,
        label: edge.label || '',
        animated: !readOnly,
        style: { stroke: '#4f46e5', strokeWidth: 3 },
        labelStyle: { fontSize: 10, fill: '#94a3b8', fontWeight: 'bold' },
        labelBgStyle: { fill: 'transparent' },
      })),
    [architectureData, readOnly]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [activeUsers, setActiveUsers] = useState<Array<{ id: string; name: string; color: string }>>([
    { id: 'local', name: 'You', color: '#3b82f6' },
  ]);
  const [isConnected, setIsConnected] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const onConnect = useCallback(
    (params: Connection) => {
      if (!readOnly) {
        setEdges((current) => addEdge(params, current));
      }
    },
    [readOnly, setEdges]
  );

  useEffect(() => {
    setNodes(initialNodes);
    setEdges(initialEdges);
  }, [initialEdges, initialNodes, setEdges, setNodes]);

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
          socket?.send(
            JSON.stringify({
              type: 'join',
              user: { color: '#10b981' },
            })
          );
        };

        socket.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'presence_update' && Array.isArray(msg.users)) {
              setActiveUsers([{ id: 'local', name: 'You', color: '#3b82f6' }, ...msg.users.filter((user: { id: string }) => user.id !== 'local')]);
            } else if (msg.type === 'node_update' && msg.node) {
              setNodes((current) => current.map((node) => (node.id === msg.node.id ? { ...node, position: msg.node.position } : node)));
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
  }, [projectId, readOnly, setNodes]);

  const handleNodesChange = useCallback(
    (changes: Parameters<typeof onNodesChange>[0]) => {
      onNodesChange(changes);
      if (readOnly) return;
      changes.forEach((change: { type?: string; position?: { x: number; y: number }; id?: string }) => {
        if (change.type === 'position' && change.position && change.id && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'node_update', node: { id: change.id, position: change.position } }));
        }
      });
    },
    [onNodesChange, readOnly]
  );

  const handleShare = useCallback(async () => {
    if (!projectId) return;
    const token = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('metis_auth') || '{}')?.access_token : null;
    const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/snapshot`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      return;
    }
    const data = await response.json();
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    setShareUrl(`${origin}${data.snapshot_url}`);
  }, [projectId]);

  if (architectureData.nodes.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-3xl border border-dashed border-border/50 bg-slate-50 dark:bg-slate-900/50">
        <span className="text-sm font-black uppercase tracking-widest text-secondary/50">No architecture data available</span>
      </div>
    );
  }

  return (
    <>
      <div className="relative h-full w-full overflow-hidden rounded-3xl border border-border/40 bg-[#0B1020] shadow-2xl">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={handleNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          attributionPosition="bottom-right"
          nodesDraggable={!readOnly}
          nodesConnectable={!readOnly}
          elementsSelectable={!readOnly}
          zoomOnScroll
          panOnDrag
        >
          <Background color="#1e293b" gap={24} size={2} />
          <Controls className="overflow-hidden rounded-xl border-white/10 bg-white/10 fill-white shadow-2xl backdrop-blur-md" />
          <MiniMap
            className="overflow-hidden rounded-xl border border-white/10 bg-black/50"
            maskColor="rgba(0,0,0,0.3)"
            nodeColor={(node) => {
              const data = node.data as CanvasNode;
              if (data.isSecurity) return '#ef4444';
              if (data.isDatabase) return '#3b82f6';
              return '#6366f1';
            }}
          />

          <Panel position="top-right" className="flex items-center gap-3 rounded-full border border-white/10 bg-black/60 px-4 py-2 shadow-2xl backdrop-blur-md">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white/70">
              <Radio className={cn('h-3.5 w-3.5', readOnly ? 'text-slate-400' : isConnected ? 'animate-pulse text-green-400' : 'text-gray-400')} />
              <span>{readOnly ? 'READ ONLY' : isConnected ? 'LIVE COLLAB' : 'OFFLINE'}</span>
            </div>
            {!readOnly && (
              <div className="flex items-center -space-x-2">
                {activeUsers.map((user, index) => (
                  <div
                    key={user.id || index}
                    title={user.name}
                    className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-slate-900 text-[10px] font-bold text-white shadow-lg"
                    style={{ backgroundColor: user.color || '#3b82f6' }}
                  >
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel position="top-left" className="flex items-center gap-2 rounded-full border border-white/10 bg-black/50 px-2 py-1.5 text-xs font-bold uppercase tracking-widest text-white/50 backdrop-blur">
            {readOnly ? (
              <span className="px-1">Shared snapshot</span>
            ) : (
              showShareButton && projectId && (
                <Button size="sm" className="h-8 gap-2 rounded-full px-3 text-[10px]" onClick={handleShare}>
                  <Share2 className="h-3.5 w-3.5" />
                  Share
                </Button>
              )
            )}
          </Panel>
        </ReactFlow>
      </div>

      {shareUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-border/80 bg-card p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-foreground">Public snapshot created</h3>
            <p className="text-sm text-secondary">Anyone with this link can view the architecture without signing in.</p>
            <div className="rounded-xl border border-border/60 bg-background p-3 text-xs text-secondary break-all">{shareUrl}</div>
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
                Copy Link
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
