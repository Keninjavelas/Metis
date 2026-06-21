'use client';

import { useEffect, useState, useRef } from 'react';
import { cn } from '@/lib/utils'; // Assuming you have cn from shadcn

interface LogLine {
  type: 'stage' | 'thought' | 'token' | 'complete' | 'error' | 'result' | 'thinking';
  content: string;
  timestamp: number;
}

interface StreamingConsoleProps {
  runId: string | null;
  onComplete?: (result: any) => void;
  onError?: (error: string) => void;
}

export function StreamingConsole({ runId, onComplete, onError }: StreamingConsoleProps) {
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const consoleEndRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  // Auto-scroll to bottom whenever logs update
  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [logs]);

  useEffect(() => {
    if (!runId) {
      setLogs([]);
      setIsComplete(false);
      return;
    }

    // Clear previous logs when new run starts
    setLogs([]);
    setIsComplete(false);
    setIsConnected(false);

    // Construct the SSE URL
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    const sseUrl = `${apiUrl}/stream/run/${runId}`;
    const eventSource = new EventSource(sseUrl);
    eventSourceRef.current = eventSource;

    eventSource.onopen = () => {
      setIsConnected(true);
    };

    // Listen for messages
    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const { type, content } = data;

        setLogs(prev => {
          // If the last log is a token and this is a token, append to it instead of creating a new block
          if (type === 'token' && prev.length > 0 && prev[prev.length - 1].type === 'token') {
            const newLogs = [...prev];
            newLogs[newLogs.length - 1].content += content;
            newLogs[newLogs.length - 1].timestamp = Date.now();
            return newLogs;
          }
          return [...prev, { type, content, timestamp: Date.now() }];
        });

        // Handle completion
        if (type === 'complete') {
          setIsComplete(true);
          if (onComplete) onComplete(data.result);
        }
        if (type === 'error') {
          if (onError) onError(content);
        }
      } catch (err) {
        console.error('Failed to parse SSE message:', err);
      }
    };

    eventSource.onerror = (err) => {
      console.error('SSE Connection Error:', err);
      if (eventSource.readyState === EventSource.CLOSED) {
        setLogs(prev => [...prev, {
          type: 'error',
          content: '⚠️ Connection lost.',
          timestamp: Date.now()
        }]);
      }
    };

    // Cleanup on unmount or runId change
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [runId, onComplete, onError]);

  const getLineColor = (type: LogLine['type']) => {
    switch (type) {
      case 'stage': return 'text-yellow-400 font-bold';
      case 'thought': return 'text-cyan-400';
      case 'token': return 'text-green-400 opacity-80';
      case 'thinking': return 'text-fuchsia-400 font-bold';
      case 'complete': return 'text-green-400 font-bold';
      case 'error': return 'text-red-500 font-bold';
      case 'result': return 'text-blue-400';
      default: return 'text-gray-400';
    }
  };

  const getPrefix = (type: LogLine['type']) => {
    switch (type) {
      case 'stage': return '▶';
      case 'thought': return '💡';
      case 'token': return '▸';
      case 'thinking': return '●';
      case 'complete': return '✔';
      case 'error': return '✖';
      default: return '';
    }
  };

  return (
    <div className="relative w-full rounded-lg border border-green-500/20 bg-black/95 backdrop-blur-sm shadow-2xl shadow-green-500/10 overflow-hidden font-mono">
      {/* Header Bar */}
      <div className="flex items-center justify-between border-b border-green-500/20 px-4 py-2 bg-black/80">
        <div className="flex items-center gap-2">
          <div className={cn("h-3 w-3 rounded-full", isConnected && !isComplete ? "bg-green-500 animate-pulse" : isComplete ? "bg-green-500" : "bg-gray-500")} />
          <span className={cn("text-xs tracking-widest uppercase font-bold", isConnected ? "text-green-400" : "text-gray-500")}>
            {isConnected && !isComplete ? 'LIVE STREAM' : isComplete ? 'COMPLETED' : 'OFFLINE'}
          </span>
          <span className="text-xs text-gray-500 ml-2">
            {runId ? `Run ID: ${runId.slice(0, 8)}` : 'Standby'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-gray-600">
            {logs.length > 0 && `${logs.length} events`}
          </span>
        </div>
      </div>

      {/* Console Output */}
      <div className="h-[500px] overflow-y-auto p-4 text-sm leading-relaxed scrollbar-thin scrollbar-track-black scrollbar-thumb-green-500/30">
        {logs.length === 0 && (
          <div className="flex items-center justify-center h-full text-gray-600 select-none">
            <span className="animate-pulse">
              ┌───[ Metis AI Terminal ]───┐<br />
              │ Awaiting execution...   │<br />
              └─────────────────────────┘
            </span>
          </div>
        )}
        
        {logs.map((log, idx) => (
          <div key={idx} className={cn("flex items-start gap-3 hover:bg-white/5 px-2 py-1 rounded transition-colors group", getLineColor(log.type))}>
            <span className="text-gray-600 select-none w-5 text-center mt-0.5 group-hover:text-green-500/40">
              {getPrefix(log.type)}
            </span>
            <span className="whitespace-pre-wrap break-all tracking-wide">
              {log.content}
            </span>
          </div>
        ))}
        
        {/* Blinking Cursor */}
        {!isComplete && logs.length > 0 && (
          <div className="flex items-center gap-3 text-green-400 mt-2 px-2">
            <span className="w-5 text-center text-gray-600 mt-0.5">▸</span>
            <span className="animate-pulse shadow-green-500 glow">█</span>
          </div>
        )}
        
        <div ref={consoleEndRef} className="h-4" />
      </div>
    </div>
  );
}
