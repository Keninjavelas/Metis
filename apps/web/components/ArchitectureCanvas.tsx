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
          'relative w-64 cursor-pointer border px-4 py-3 shadow-lg transition-all duration-300',
          data.isSecurity
            ? 'border-[#ff5e46]/60 bg-[#2a1210] text-[#ece5da]'
            : data.isDatabase
              ? 'border-[#8fb8a6]/50 bg-[#10201b] text-[#ece5da]'
              : 'border-[#3a352e] bg-[#171512] text-[#ece5da]',
          isHovered && 'border-primary shadow-xl shadow-black/40'
        )}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={() => data.onClick?.(data)}
      >
        <div className="mb-2 flex items-center gap-3">
          <div
            className={cn(
              'border p-2',
              data.isSecurity ? 'border-[#ff5e46]/40 text-[#ff5e46]' : data.isDatabase ? 'border-[#8fb8a6]/40 text-[#8fb8a6]' : 'border-[#3a352e] text-[#ece5da]/70'
            )}
          >
            <Icon className="h-4 w-4" />
          </div>
          <div className="line-clamp-1 font-display text-base leading-tight">{data.label}</div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-[#3a352e] pt-3 font-mono text-[8px] uppercase tracking-[0.18em] text-[#9b9284]">
          <span>{data.type || 'Service'}</span>
        </div>

        {isHovered && (data.description || data.cost != null || data.risk) && (
          <div className="absolute left-1/2 top-full z-50 mt-4 w-72 -translate-x-1/2 border border-[#3a352e] bg-[#0d0c0b] p-4 text-xs text-[#ece5da] shadow-2xl">
            {data.description && (
              <p className="mb-3 leading-relaxed text-[#9b9284]">{data.description}</p>
            )}
            {(data.cost != null || data.risk) && (
              <div className="flex items-center gap-4 border-t border-[#3a352e] pt-3">
                {data.cost != null && (
                  <div>
                    <span className="mb-0.5 block font-mono text-[8px] uppercase tracking-[0.16em] text-[#6f675c]">Est. Cost</span>
                    <span className="font-mono font-bold text-[#8fb8a6]">${data.cost}/mo</span>
                  </div>
                )}
                {data.risk && (
                  <div>
                    <span className="mb-0.5 block font-mono text-[8px] uppercase tracking-[0.16em] text-[#6f675c]">Risk Level</span>
                    <span
                      className={cn(
                        'font-mono font-bold',
                        data.risk === 'High' ? 'text-[#ff5e46]' : data.risk === 'Medium' ? 'text-[#d9a441]' : 'text-[#8fb8a6]'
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
        style: { stroke: '#8f5a45', strokeWidth: 1.5 },
        labelStyle: { fontSize: 9, fill: '#9b9284', fontFamily: 'IBM Plex Mono, monospace', letterSpacing: '0.12em' },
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
      <div className="flex h-full w-full items-center justify-center border border-dashed border-border bg-background">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-secondary/60">00 / No architecture on file</span>
      </div>
    );
  }

  return (
    <>
      <div className="relative h-full w-full overflow-hidden border border-[#2e2a25] bg-[#0b0a09]">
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
          <Background color="#26221d" gap={24} size={1} />
          <Controls className="overflow-hidden rounded-none border border-[#3a352e] bg-[#171512] fill-[#ece5da] shadow-none [&>button]:border-b-[#3a352e] [&>button:hover]:bg-[#26221d]" />
          <MiniMap
            className="overflow-hidden rounded-none border border-[#3a352e] bg-[#0d0c0b]"
            maskColor="rgba(8,7,6,0.72)"
            nodeColor={(node) => {
              const data = node.data as CanvasNode;
              if (data.isSecurity) return '#ff5e46';
              if (data.isDatabase) return '#8fb8a6';
              return '#6f675c';
            }}
          />

          <Panel position="top-right" className="flex items-center gap-3 border border-[#3a352e] bg-[#0d0c0b]/90 px-4 py-2">
            <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-[#9b9284]">
              <Radio className={cn('h-3 w-3', readOnly ? 'text-[#6f675c]' : isConnected ? 'animate-pulse text-[#8fb8a6]' : 'text-[#d9a441]')} />
              <span>{readOnly ? 'Read only' : isConnected ? 'Live collab' : 'Offline'}</span>
            </div>
            {!readOnly && (
              <div className="flex items-center -space-x-1.5">
                {activeUsers.map((user, index) => (
                  <div
                    key={user.id || index}
                    title={user.name}
                    className="flex h-6 w-6 items-center justify-center border border-[#0d0c0b] text-[9px] font-bold text-[#ece5da]"
                    style={{ backgroundColor: user.color || '#3b82f6' }}
                  >
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel position="top-left" className="flex items-center gap-2 border border-[#3a352e] bg-[#0d0c0b]/90 px-2 py-1.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[#9b9284]">
            {readOnly ? (
              <span className="px-1">Shared snapshot</span>
            ) : (
              showShareButton && projectId && (
                <Button size="sm" className="h-7 gap-2 rounded-none px-3 font-mono text-[9px] uppercase tracking-[0.18em]" onClick={handleShare}>
                  <Share2 className="h-3 w-3" />
                  Share
                </Button>
              )
            )}
          </Panel>
        </ReactFlow>
      </div>

      {shareUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg space-y-5 border border-border bg-background p-6 shadow-plate">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <h3 className="font-display text-xl text-foreground">Public snapshot created</h3>
              <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-secondary/60">Share / 001</span>
            </div>
            <p className="text-sm text-secondary">Anyone with this link can view the architecture without signing in.</p>
            <div className="border border-border bg-surface/60 p-3 font-mono text-[11px] leading-relaxed text-secondary break-all">{shareUrl}</div>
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
