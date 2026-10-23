"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BookOpen, Compass, Loader2, MessageSquareText, Sparkles, Trash2 } from "lucide-react";

import { askAboutProject, explainProjectContext, type GuideResponse } from "@/lib/api/guide";
import { Button, Textarea } from "@/components/ui";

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

  const { mutate: runContextual } = contextualMutation;
  const { mutate: runProject } = projectMutation;

  useEffect(() => {
    if (!request) {
      return;
    }

    if (request.mode === "contextual") {
      runContextual({ topic: request.topic, prompt: request.prompt });
      return;
    }

    runProject({ question: request.question });
    setQuestion(request.question);
  }, [request, runContextual, runProject]);

  const isPending = contextualMutation.isPending || projectMutation.isPending;
  const errorMessage = contextualMutation.error?.message || projectMutation.error?.message || null;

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
    contextualMutation.reset();
    projectMutation.reset();
  };

  return (
    <section className="rounded-xl border border-border bg-surface">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Compass className="h-4 w-4 text-primary" />
            Metis Guide
          </div>
          <p className="max-w-2xl text-sm text-secondary">
            Ask about this project&apos;s architecture, risks, ADRs, compliance findings, cost model, or artifacts.
          </p>
        </div>
        {response && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClearChat}
            className="text-secondary"
            title="Clear conversation"
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            Clear
          </Button>
        )}
      </header>

      <div className="grid gap-5 p-5 xl:grid-cols-2">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="metis-guide-question" className="flex items-center gap-1.5 text-xs font-medium text-secondary">
              <MessageSquareText className="h-3.5 w-3.5" />
              Your question
            </label>
            <select
              aria-label="Insert a suggested question"
              onChange={(event) => {
                if (event.target.value) {
                  setQuestion(event.target.value);
                }
              }}
              value=""
              className="max-w-[220px] rounded-lg border border-border bg-background px-2 py-1 text-xs text-secondary outline-none focus:border-primary"
            >
              <option value="" disabled>
                Suggested questions
              </option>
              {DEFAULT_SUGGESTED_QUESTIONS.map((suggested) => (
                <option key={suggested} value={suggested}>
                  {suggested}
                </option>
              ))}
            </select>
          </div>

          <Textarea
            id="metis-guide-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder={quickActions[0]?.prompt ?? "Ask about this project"}
            className="min-h-24 rounded-lg border-border bg-background text-sm"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-secondary">Answers are grounded in this project&apos;s generated outputs.</p>
            <Button
              onClick={handleSubmit}
              disabled={isPending || !question.trim()}
              size="sm"
              className="rounded-lg"
            >
              {isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Ask
            </Button>
          </div>

          {quickActions.length > 0 && (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs font-medium text-secondary">Suggested topics</p>
              <div className="flex flex-wrap gap-2">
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
                    className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-border bg-background p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-secondary">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Response
            </div>
            {isPending && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-secondary">
                <Loader2 className="h-3 w-3 animate-spin" />
                Building explanation
              </span>
            )}
          </div>

          {isPending ? (
            <div className="flex min-h-52 flex-col items-center justify-center gap-2 text-center">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <p className="text-sm font-medium text-foreground">Building a grounded explanation</p>
              <p className="max-w-xs text-xs text-secondary">
                Reading the brief, architecture outputs, risks, compliance findings, and cost model.
              </p>
            </div>
          ) : errorMessage ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-400">
              {errorMessage}
            </div>
          ) : response ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-foreground">{response.title}</h3>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-secondary">{response.answer}</p>
              </div>

              {response.key_points.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-secondary">Key points</p>
                  <ul className="space-y-1.5">
                    {response.key_points.map((point, index) => (
                      <li
                        key={`${point}-${index}`}
                        className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground"
                      >
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {response.citations.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-secondary">Grounded in</p>
                  <div className="flex flex-wrap gap-1.5">
                    {response.citations.map((citation, index) => (
                      <span
                        key={`${citation}-${index}`}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-medium text-secondary"
                      >
                        <BookOpen className="h-3 w-3" />
                        {citation}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {response.suggested_questions.length > 0 && (
                <div className="space-y-1.5 border-t border-border pt-3">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-secondary">Ask next</p>
                  <div className="flex flex-wrap gap-1.5">
                    {response.suggested_questions.map((suggestion, index) => (
                      <button
                        key={`${suggestion}-${index}`}
                        type="button"
                        onClick={() =>
                          onRunRequest({
                            mode: "project",
                            question: suggestion,
                            nonce: Date.now(),
                          })
                        }
                        className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex min-h-52 flex-col items-center justify-center gap-2 text-center">
              <Compass className="h-5 w-5 text-secondary/60" />
              <p className="text-sm font-medium text-foreground">No question yet</p>
              <p className="max-w-xs text-xs text-secondary">
                Use a suggested topic or ask your own question to get a grounded explanation.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
