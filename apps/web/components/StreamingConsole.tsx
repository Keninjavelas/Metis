'use client';

import { useEffect, useRef, useState } from 'react';

import { authenticatedFetch } from '@/lib/api/client';
import { cn } from '@/lib/utils';

type LogLineType = 'stage' | 'thought' | 'token' | 'complete' | 'error' | 'result' | 'thinking' | 'stage_summary';

interface LogLine {
  type: LogLineType;
  content: string;
  timestamp: number;
  stage?: string;
}

interface StreamingConsoleProps {
  runId: string | null;
  onComplete?: (result: unknown) => void;
  onError?: (error: string) => void;
  hackathonMode?: boolean;
}

export function StreamingConsole({ runId, onComplete, onError, hackathonMode = false }: StreamingConsoleProps) {
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const consoleEndRef = useRef<HTMLDivElement>(null);
  const onCompleteRef = useRef(onComplete);
  const onErrorRef = useRef(onError);

  // Callers pass inline lambdas; keeping them in refs prevents every log update
  // from re-running the stream effect and opening duplicate SSE connections.
  useEffect(() => {
    onCompleteRef.current = onComplete;
    onErrorRef.current = onError;
  }, [onComplete, onError]);

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [logs]);

  useEffect(() => {
    if (!runId) {
      setLogs([]);
      setIsComplete(false);
      return;
    }

    setLogs([]);
    setIsComplete(false);
    setIsConnected(false);

    const controller = new AbortController();

    const handleEvent = (data: {
      type?: string;
      content?: string;
      summary?: string;
      stage?: string;
      result?: unknown;
    }) => {
      const nextType = data.type as LogLineType;
      const content = data.summary || data.content || '';

      setLogs((current) => {
        if (nextType === 'token' && current.length > 0 && current[current.length - 1].type === 'token') {
          const merged = [...current];
          merged[merged.length - 1] = {
            ...merged[merged.length - 1],
            content: `${merged[merged.length - 1].content}${content}`,
            timestamp: Date.now(),
          };
          return merged;
        }
        return [...current, { type: nextType, content, stage: data.stage, timestamp: Date.now() }];
      });

      if (nextType === 'complete') {
        setIsComplete(true);
        onCompleteRef.current?.(data.result);
      }
      if (nextType === 'error') {
        onErrorRef.current?.(content);
      }
    };

    const connect = async () => {
      const ssePath = `/stream/run/${runId}${hackathonMode ? '?hackathon_mode=true' : ''}`;
      try {
        // EventSource cannot attach an Authorization header, so stream with fetch.
        const response = await authenticatedFetch(ssePath, {
          headers: { Accept: 'text/event-stream' },
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          throw new Error(`Stream failed with status ${response.status}`);
        }

        setIsConnected(true);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let boundary = buffer.indexOf('\n\n');
          while (boundary !== -1) {
            const frame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            for (const line of frame.split('\n')) {
              if (!line.startsWith('data: ')) continue;
              try {
                handleEvent(JSON.parse(line.slice(6)));
              } catch (error) {
                console.error('Failed to parse SSE message:', error);
              }
            }
            boundary = buffer.indexOf('\n\n');
          }
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setIsConnected(false);
        setLogs((current) => [
          ...current,
          {
            type: 'error',
            content: error instanceof Error ? error.message : 'Connection lost.',
            timestamp: Date.now(),
          },
        ]);
      }
    };

    void connect();

    return () => {
      controller.abort();
    };
  }, [hackathonMode, runId]);

  const getLineColor = (type: LogLineType) => {
    switch (type) {
      case 'stage':
        return 'text-yellow-400 font-bold';
      case 'thought':
        return 'text-cyan-400';
      case 'token':
        return 'text-green-400 opacity-80';
      case 'thinking':
        return 'text-fuchsia-400 font-bold';
      case 'complete':
        return 'text-green-400 font-bold';
      case 'error':
        return 'text-red-500 font-bold';
      case 'result':
        return 'text-blue-400';
      default:
        return 'text-gray-400';
    }
  };

  const getPrefix = (type: LogLineType) => {
    switch (type) {
      case 'stage':
        return '>';
      case 'thought':
        return '*';
      case 'token':
        return '-';
      case 'thinking':
        return 'o';
      case 'complete':
        return '+';
      case 'error':
        return 'x';
      default:
        return '';
    }
  };

  const summaryCards = logs.filter((log) => log.type === 'stage_summary');

  return (
    <div data-testid="streaming-console" className="relative w-full overflow-hidden rounded-lg border border-green-500/20 bg-black/95 font-mono shadow-2xl shadow-green-500/10 backdrop-blur-sm">
      <div className="flex items-center justify-between border-b border-green-500/20 bg-black/80 px-4 py-2">
        <div className="flex items-center gap-2">
          <div className={cn('h-3 w-3 rounded-full', isConnected && !isComplete ? 'animate-pulse bg-green-500' : isComplete ? 'bg-green-500' : 'bg-gray-500')} />
          <span className={cn('text-xs font-bold uppercase tracking-widest', isConnected ? 'text-green-400' : 'text-gray-500')}>
            {hackathonMode ? 'HACKATHON REPLAY' : isConnected && !isComplete ? 'LIVE STREAM' : isComplete ? 'COMPLETED' : 'OFFLINE'}
          </span>
          <span className="ml-2 text-xs text-gray-500">{runId ? `Run ID: ${runId.slice(0, 8)}` : 'Standby'}</span>
        </div>
      </div>

      {hackathonMode ? (
        <div className="grid gap-4 p-4 md:grid-cols-2">
          {summaryCards.length === 0 ? (
            <div className="col-span-full rounded-xl border border-white/10 bg-white/5 p-6 text-center text-sm text-gray-500">
              Preparing condensed hackathon replay...
            </div>
          ) : (
            summaryCards.map((log, index) => (
              <div key={`${log.stage}-${index}`} className="rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-green-400">{log.stage?.replace(/_/g, ' ')}</p>
                <p className="mt-2 text-sm text-slate-100">{log.content}</p>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="h-[500px] overflow-y-auto p-4 text-sm leading-relaxed scrollbar-thin scrollbar-track-black scrollbar-thumb-green-500/30">
          {logs.length === 0 && (
            <div className="flex h-full items-center justify-center text-gray-600 select-none">
              <span className="animate-pulse">Awaiting execution...</span>
            </div>
          )}

          {logs.map((log, index) => (
            <div key={index} className={cn('group flex items-start gap-3 rounded px-2 py-1 transition-colors hover:bg-white/5', getLineColor(log.type))}>
              <span className="mt-0.5 w-5 select-none text-center text-gray-600 group-hover:text-green-500/40">{getPrefix(log.type)}</span>
              <span className="break-all whitespace-pre-wrap tracking-wide">{log.content}</span>
            </div>
          ))}

          {!isComplete && logs.length > 0 && (
            <div className="mt-2 flex items-center gap-3 px-2 text-green-400">
              <span className="mt-0.5 w-5 text-center text-gray-600">-</span>
              <span className="animate-pulse">█</span>
            </div>
          )}

          <div ref={consoleEndRef} className="h-4" />
        </div>
      )}
    </div>
  );
}
