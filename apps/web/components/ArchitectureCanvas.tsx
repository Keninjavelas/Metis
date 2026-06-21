'use client';

import React, { useCallback, useMemo, useState } from 'react';
import ReactFlow, {
  Node,
  Edge,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Panel,
  Position,
  Handle
} from 'reactflow';
import 'reactflow/dist/style.css';
import { Shield, Database, LayoutTemplate, Box, FileCode2 } from 'lucide-react';
import { cn } from '@/lib/utils';

// Custom Node Component (to display cost/risk score on hover)
const CustomNode = ({ data }: { data: any }) => {
  const [isHovered, setIsHovered] = useState(false);
  
  const Icon = data.isSecurity ? Shield :
               data.isDatabase ? Database :
               data.isFrontend ? LayoutTemplate :
               data.isApi ? FileCode2 : Box;

  return (
    <>
      <Handle type="target" position={Position.Left} className="w-2 h-2 bg-primary" />
      <div 
        className={cn(
          "w-64 px-4 py-3 rounded-2xl border-2 shadow-xl transition-all duration-300 cursor-pointer backdrop-blur-md",
          data.isSecurity ? 'border-red-500/50 bg-red-500/10 dark:bg-red-900/30' : 
          data.isDatabase ? 'border-blue-500/50 bg-blue-500/10 dark:bg-blue-900/30' : 
          'border-primary/30 bg-white/80 dark:bg-slate-800/80',
          isHovered && 'scale-105 shadow-primary/20 border-primary shadow-2xl'
        )}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={() => data.onClick && data.onClick(data)}
      >
        <div className="flex items-center gap-3 mb-2">
          <div className={cn(
            "p-2 rounded-xl",
            data.isSecurity ? "bg-red-500/20 text-red-500" :
            data.isDatabase ? "bg-blue-500/20 text-blue-500" :
            "bg-primary/20 text-primary"
          )}>
            <Icon className="h-4 w-4" />
          </div>
          <div className="font-bold text-sm tracking-tight line-clamp-1">{data.label}</div>
        </div>
        
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-border/50 text-[10px] font-black uppercase tracking-widest text-secondary/70">
          <span>{data.type || "Service"}</span>
        </div>

        {isHovered && (
          <div className="absolute top-full left-1/2 -translate-x-1/2 mt-4 p-4 bg-black text-white text-xs rounded-xl w-72 z-50 shadow-2xl border border-white/10 animate-in fade-in slide-in-from-top-2">
            <p className="font-medium text-gray-300 leading-relaxed mb-3">
              {data.description || 'Click for details'}
            </p>
            <div className="flex items-center gap-4 border-t border-white/10 pt-3">
              <div>
                <span className="block text-[9px] uppercase tracking-widest text-gray-500 mb-0.5">Est. Cost</span>
                <span className="font-mono text-green-400 font-bold">${data.cost || '0'}/mo</span>
              </div>
              <div>
                <span className="block text-[9px] uppercase tracking-widest text-gray-500 mb-0.5">Risk Level</span>
                <span className={cn(
                  "font-mono font-bold",
                  data.risk === 'High' ? 'text-red-400' :
                  data.risk === 'Medium' ? 'text-yellow-400' : 'text-blue-400'
                )}>{data.risk || 'Low'}</span>
              </div>
            </div>
            <div className="mt-3 text-[10px] text-primary bg-primary/10 py-1.5 px-3 rounded-lg text-center font-bold">
              Click to view Boardroom synthesis
            </div>
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="w-2 h-2 bg-primary" />
    </>
  );
};

// Node Types Registration
const nodeTypes = {
  custom: CustomNode,
};

export interface ArchitectureCanvasProps {
  architectureData: {
    nodes: Array<{ id: string; label: string; type: string; cost?: number; risk?: string; description?: string; isSecurity?: boolean; isDatabase?: boolean; isFrontend?: boolean; isApi?: boolean }>;
    edges: Array<{ source: string; target: string; label?: string }>;
  };
  onNodeClick?: (node: any) => void;
}

export function ArchitectureCanvas({ architectureData, onNodeClick }: ArchitectureCanvasProps) {
  // Convert incoming data to React Flow format
  const initialNodes: Node[] = useMemo(() => {
    return architectureData.nodes.map((n, idx) => ({
      id: n.id,
      type: 'custom',
      position: { 
        x: 100 + (idx % 3) * 350,  // Auto-layout: grid pattern
        y: 100 + Math.floor(idx / 3) * 200 
      },
      data: { 
        ...n, 
        onClick: onNodeClick 
      },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    }));
  }, [architectureData, onNodeClick]);

  const initialEdges: Edge[] = useMemo(() => {
    return architectureData.edges.map((e) => ({
      id: `e-${e.source}-${e.target}`,
      source: e.source,
      target: e.target,
      label: e.label || '',
      animated: true,
      style: { stroke: '#4f46e5', strokeWidth: 3 },
      labelStyle: { fontSize: 10, fill: '#94a3b8', fontWeight: 'bold' },
      labelBgStyle: { fill: 'transparent' }
    }));
  }, [architectureData]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  const onConnect = useCallback((params: Connection) => setEdges((eds) => addEdge(params, eds)), []);

  // Update nodes if data changes
  React.useEffect(() => {
    setNodes(initialNodes);
    setEdges(initialEdges);
  }, [initialNodes, initialEdges, setNodes, setEdges]);

  // If no data, show a placeholder
  if (architectureData.nodes.length === 0) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-slate-50 dark:bg-slate-900/50 rounded-3xl border border-dashed border-border/50">
        <span className="text-secondary/50 font-black uppercase tracking-widest text-sm">No architecture data available</span>
      </div>
    );
  }

  return (
    <div className="h-full w-full rounded-3xl border border-border/40 overflow-hidden bg-[#0B1020] relative shadow-2xl">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        attributionPosition="bottom-right"
      >
        <Background color="#1e293b" gap={24} size={2} />
        <Controls className="bg-white/10 border-white/10 backdrop-blur-md fill-white shadow-2xl rounded-xl overflow-hidden" />
        <MiniMap 
          className="bg-black/50 border border-white/10 rounded-xl overflow-hidden" 
          maskColor="rgba(0,0,0,0.3)"
          nodeColor={(n) => {
            const data = n.data as any;
            if (data.isSecurity) return '#ef4444';
            if (data.isDatabase) return '#3b82f6';
            return '#6366f1';
          }}
        />
        <Panel position="top-left" className="text-xs text-white/50 bg-black/50 px-4 py-2 rounded-full backdrop-blur border border-white/10 font-bold uppercase tracking-widest">
          Interactive Architecture Blueprint
        </Panel>
      </ReactFlow>
    </div>
  );
}
