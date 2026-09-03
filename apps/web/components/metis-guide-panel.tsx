"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Compass, Loader2, MessageSquareText, Sparkles, Trash2, HelpCircle, ExternalLink } from "lucide-react";

import { askAboutProject, explainProjectContext, type GuideResponse } from "@/lib/api/guide";
import { Badge, Button, Textarea } from "@/components/ui";

export type GuideQuickAction = {
  id: string;
  label: string;
  topic: string;
  prompt: string;
};

export type GuideRequest =
  | {
      mode: "contextual";
      topic: string;
      prompt: string;
      nonce: number;
    }
  | {
      mode: "project";
      question: string;
      nonce: number;
    };

interface MetisGuidePanelProps {
  projectId: string;
  runId?: string;
  request: GuideRequest | null;
  quickActions: GuideQuickAction[];
  onRunRequest: (request: GuideRequest) => void;
}

const DEFAULT_SUGGESTED_QUESTIONS = [
  "Why did you choose this architecture design?",
  "What are the primary security and compliance risks?",
  "How can we reduce monthly infrastructure costs?",
  "Explain the data persistence and caching strategy.",
];

export function MetisGuidePanel({
  projectId,
  runId,
  request,
  quickActions,
  onRunRequest,
}: MetisGuidePanelProps) {
  const [question, setQuestion] = useState("");
  const [response, setResponse] = useState<GuideResponse | null>(null);

  const contextualMutation = useMutation({
    mutationFn: ({ topic, prompt }: { topic: string; prompt: string }) =>
      explainProjectContext(projectId, { topic, prompt, runId }),
    onSuccess: setResponse,
  });

  const projectMutation = useMutation({
    mutationFn: ({ question: currentQuestion }: { question: string }) =>
      askAboutProject(projectId, { question: currentQuestion, runId }),
    onSuccess: setResponse,
  });

  useEffect(() => {
    if (!request) {
      return;
    }

    if (request.mode === "contextual") {
      contextualMutation.mutate({ topic: request.topic, prompt: request.prompt });
      return;
    }

    projectMutation.mutate({ question: request.question });
    setQuestion(request.question);
  }, [request?.nonce]);

  const isPending = contextualMutation.isPending || projectMutation.isPending;
  const errorMessage = contextualMutation.error?.message || projectMutation.error?.message || null;

  const placeholder = useMemo(() => {
    if (quickActions[0]) {
      return `Ask about this project, for example: ${quickActions[0].prompt}`;
    }
    return "Ask About This Project";
  }, [quickActions]);

  const handleSubmit = () => {
    const trimmed = question.trim();
    if (!trimmed) {
      return;
    }

    onRunRequest({
      mode: "project",
      question: trimmed,
      nonce: Date.now(),
    });
  };

  const handleClearChat = () => {
    setQuestion("");
    setResponse(null);
  };

  const scrollToArtifact = (citation: string) => {
    const el = document.getElementById(`artifact-${citation}`) || document.querySelector('[data-artifact-center]');
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <section className="mb-10 rounded-[2rem] border border-primary/15 bg-primary/[0.03] p-8 shadow-sm">
      <div className="grid gap-8 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Badge tone="primary" className="rounded-full px-4 py-1.5 text-[10px] font-black tracking-[0.28em]">
                  METIS GUIDE
                </Badge>
                <span className="text-[11px] font-bold uppercase tracking-[0.24em] text-secondary/50">
                  Explain and explore this solution
                </span>
              </div>
              <h2 className="text-2xl font-black tracking-tight text-foreground uppercase italic">
                Project-Aware Guidance
              </h2>
              <p className="max-w-3xl text-sm font-medium leading-relaxed text-secondary">
                Grounded in the project brief, architecture outputs, risks, compliance findings, ADRs, cost models, and delivery artifacts.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {response && (
                <button
                  onClick={handleClearChat}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/50 bg-white dark:bg-card text-xs font-bold text-secondary hover:text-red-600 transition-colors shadow-sm"
                  title="Clear Conversation"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear Chat
                </button>
              )}
              <div className="rounded-2xl border border-border/40 bg-white/70 px-4 py-3 text-xs font-bold uppercase tracking-[0.2em] text-secondary/60">
                Workspace First
              </div>
            </div>
          </div>

          {/* Question Input Box */}
          <div className="rounded-[1.75rem] border border-border/40 bg-white/80 dark:bg-card/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <MessageSquareText className="h-4 w-4 text-primary" />
                Ask About This Project
              </div>

              {/* Suggested Questions Dropdown */}
              <div className="relative">
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      setQuestion(e.target.value);
                    }
                  }}
                  value=""
                  className="text-xs bg-secondary/10 text-foreground border border-border/50 rounded-xl px-3 py-1.5 font-medium outline-none cursor-pointer hover:bg-secondary/20"
                >
                  <option value="" disabled>💡 Suggested Questions...</option>
                  {DEFAULT_SUGGESTED_QUESTIONS.map((sq) => (
                    <option key={sq} value={sq}>
                      {sq}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder={placeholder}
              className="min-h-28 rounded-2xl border-border/50 bg-transparent text-sm"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs font-medium text-secondary/70">
                Metis Guide clarifies the workspace. It does not replace it.
              </p>
              <Button onClick={handleSubmit} disabled={isPending || !question.trim()} className="rounded-2xl px-6 py-3 text-sm font-bold">
                Ask About This Project
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.2em] text-secondary/50">
              <Compass className="h-4 w-4 text-primary" />
              Contextual Intelligence
            </div>
            <div className="flex flex-wrap gap-3">
              {quickActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={() =>
                    onRunRequest({
                      mode: "contextual",
                      topic: action.topic,
                      prompt: action.prompt,
                      nonce: Date.now(),
                    })
                  }
                  className="rounded-full border border-border/50 bg-white dark:bg-card px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] text-foreground transition hover:border-primary/40 hover:text-primary shadow-sm"
                >
                  {action.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Guide Response Output Panel */}
        <div className="rounded-[1.75rem] border border-border/40 bg-white/80 dark:bg-card/80 p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between border-b border-border/40 pb-4">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <Sparkles className="h-4 w-4 text-primary" />
              Guide Response
            </div>
            {isPending && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-green-500 bg-green-500/10 border border-green-500/20 px-3 py-1 rounded-full">
                <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
                Thinking...
              </span>
            )}
          </div>

          {isPending ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-sm font-medium text-secondary p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-green-500/10 text-green-500">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
              <p className="font-semibold text-foreground">Building grounded explanation...</p>
              <p className="text-xs text-secondary/70">Synthesizing design brief, architecture graph, and compliance benchmarks.</p>
            </div>
          ) : errorMessage ? (
            <div className="min-h-64 rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950/20 p-5 text-sm text-red-700 dark:text-red-400">
              {errorMessage}
            </div>
          ) : response ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <h3 className="text-lg font-black tracking-tight text-foreground">{response.title}</h3>
                <p className="text-sm leading-relaxed text-secondary whitespace-pre-wrap">{response.answer}</p>
              </div>

              {response.key_points.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-black uppercase tracking-[0.22em] text-secondary/50">Key Points</p>
                  <ul className="space-y-2">
                    {response.key_points.map((point) => (
                      <li key={point} className="rounded-2xl bg-secondary/5 border border-border/40 px-4 py-3 text-sm font-medium text-foreground/85">
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Citations as clickable artifact deep-links */}
              {response.citations.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-black uppercase tracking-[0.22em] text-secondary/50">Grounded In (Clickable Citations)</p>
                  <div className="flex flex-wrap gap-2">
                    {response.citations.map((citation) => (
                      <button
                        key={citation}
                        onClick={() => scrollToArtifact(citation)}
                        className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 rounded-full px-3 py-1 transition-colors cursor-pointer"
                      >
                        <ExternalLink className="h-3 w-3" />
                        {citation}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {response.suggested_questions.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-[11px] font-black uppercase tracking-[0.22em] text-secondary/50">Suggested Next Questions</p>
                  <div className="flex flex-wrap gap-2">
                    {response.suggested_questions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() =>
                          onRunRequest({
                            mode: "project",
                            question: suggestion,
                            nonce: Date.now(),
                          })
                        }
                        className="rounded-full border border-primary/20 bg-primary/5 px-3 py-2 text-xs font-bold text-primary transition hover:bg-primary/10 text-left"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
              <div className="rounded-full border border-border/40 bg-secondary/5 p-4">
                <Compass className="h-6 w-6 text-primary" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-foreground">Need help understanding this project?</p>
                <p className="text-sm text-secondary">
                  Use a contextual action or ask Metis Guide about the current architecture, risks, ADRs, compliance findings, or cost model.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
