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
  onStage?: (stage: string) => void;
  hackathonMode?: boolean;
}

export function StreamingConsole({ runId, onComplete, onError, onStage, hackathonMode = false }: StreamingConsoleProps) {
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const consoleEndRef = useRef<HTMLDivElement>(null);
  const onCompleteRef = useRef(onComplete);
  const onErrorRef = useRef(onError);
  const onStageRef = useRef(onStage);

  // Callers pass inline lambdas; keeping them in refs prevents every log update
  // from re-running the stream effect and opening duplicate SSE connections.
  useEffect(() => {
    onCompleteRef.current = onComplete;
    onErrorRef.current = onError;
    onStageRef.current = onStage;
  }, [onComplete, onError, onStage]);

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

      if (data.stage) {
        onStageRef.current?.(String(data.stage).toLowerCase());
      } else if (nextType === 'stage') {
        const parsed = /(?:starting|replaying):\s*([a-z_]+)/i.exec(content);
        if (parsed?.[1]) onStageRef.current?.(parsed[1].toLowerCase());
      }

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
        return 'text-[#ff5e46] font-bold';
      case 'thought':
        return 'text-[#8fb8a6]';
      case 'token':
        return 'text-[#ece5da]/80';
      case 'thinking':
        return 'text-[#d9a441] font-bold';
      case 'complete':
        return 'text-[#8fb8a6] font-bold';
      case 'error':
        return 'text-[#ff5e46] font-bold';
      case 'result':
        return 'text-[#ece5da]';
      default:
        return 'text-[#ece5da]/50';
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
    <div
      data-testid="streaming-console"
      className="relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0d0c0b] font-mono text-[#ece5da] shadow-card"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              'h-1.5 w-1.5',
              isConnected && !isComplete
                ? 'animate-pulse bg-[#ff5e46]'
                : isComplete
                  ? 'bg-[#8fb8a6]'
                  : 'bg-[#6f675c]'
            )}
          />
          <span
            className={cn(
              'text-[11px] font-semibold uppercase tracking-[0.12em]',
              isConnected && !isComplete
                ? 'text-[#ff5e46]'
                : isComplete
                  ? 'text-[#8fb8a6]'
                  : 'text-[#6f675c]'
            )}
          >
            {hackathonMode
              ? 'Hackathon replay'
              : isConnected && !isComplete
                ? 'Live execution'
                : isComplete
                  ? 'Completed'
                  : 'Standby'}
          </span>
          <span className="text-[10px] uppercase tracking-[0.08em] text-[#6f675c]">
            {runId ? `Run ${runId.slice(0, 8)}` : 'No run'}
          </span>
        </div>
        <span className="hidden text-[10px] uppercase tracking-[0.1em] text-[#6f675c] sm:block">
          Metis / Agent stream
        </span>
      </div>

      {hackathonMode ? (
        <div className="grid gap-px bg-[#2e2a25] md:grid-cols-2">
          {summaryCards.length === 0 ? (
            <div className="col-span-full bg-[#0d0c0b] p-8 text-center text-sm text-[#6f675c]">
              Preparing condensed hackathon replay…
            </div>
          ) : (
            summaryCards.map((log, index) => (
              <div key={`${log.stage}-${index}`} className="bg-[#0d0c0b] p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#ff8a76]">
                  {String(index + 1).padStart(2, '0')} / {log.stage?.replace(/_/g, ' ')}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#ece5da]">{log.content}</p>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="h-[500px] overflow-y-auto p-4 text-sm leading-relaxed custom-scrollbar">
          {logs.length === 0 && (
            <div className="flex h-full select-none items-center justify-center text-[#6f675c]">
              <span className="animate-pulse">Awaiting execution…</span>
            </div>
          )}

          {logs.map((log, index) => (
            <div
              key={index}
              className={cn(
                'group flex items-start gap-3 border-b border-[#2e2a25]/60 px-2 py-1.5 transition-colors hover:bg-[#ece5da]/5',
                getLineColor(log.type)
              )}
            >
              <span className="mt-0.5 w-4 select-none text-center text-[#6f675c] group-hover:text-[#ff5e46]/60">
                {getPrefix(log.type)}
              </span>
              <span className="whitespace-pre-wrap break-all tracking-wide">{log.content}</span>
            </div>
          ))}

          {!isComplete && logs.length > 0 && (
            <div className="mt-2 flex items-center gap-3 px-2 text-[#ff5e46]">
              <span className="mt-0.5 w-4 text-center text-[#6f675c]">-</span>
              <span className="animate-pulse">█</span>
            </div>
          )}

          <div ref={consoleEndRef} className="h-4" />
        </div>
      )}
    </div>
  );
}
