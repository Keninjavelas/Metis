"use client";

import { useState } from "react";
import { MessageSquare, X, Loader2 } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { motion, AnimatePresence } from "framer-motion";
import { fetchClient } from "@/lib/api/client";

export function FeedbackModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [type, setType] = useState<"bug" | "feature" | "ux">("feature");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await fetchClient("/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, description }),
      });
      setSubmitted(true);
      setDescription("");
      setTimeout(() => {
        setIsOpen(false);
        setSubmitted(false);
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit feedback.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white shadow-lg transition-colors hover:bg-primary/90"
        aria-label="Send feedback"
      >
        <MessageSquare className="h-5 w-5" />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-md p-6"
          >
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="relative max-h-[90vh] w-full max-w-md space-y-5 overflow-y-auto rounded-xl border border-border bg-surface p-5 shadow-2xl"
            >
              <button
                onClick={() => setIsOpen(false)}
                className="absolute right-3 top-3 rounded-lg p-1 text-secondary transition-colors hover:bg-secondary/10 hover:text-foreground"
                aria-label="Close feedback form"
              >
                <X className="h-5 w-5" />
              </button>

              {submitted ? (
                <div className="space-y-3 py-8 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-green-500/10 text-green-600 dark:text-green-400">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground">Feedback received</h3>
                  <p className="text-sm text-secondary">Thank you. Your feedback helps us improve Metis.</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="space-y-1 pr-8">
                    <h3 className="text-lg font-semibold text-foreground">Send feedback</h3>
                    <p className="text-sm text-secondary">Tell us what is working and what is not.</p>
                  </div>

                  <fieldset className="space-y-2">
                    <legend className="text-xs font-medium text-secondary">Feedback type</legend>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setType("feature")}
                        aria-pressed={type === "feature"}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${type === "feature" ? "border-primary bg-primary text-white" : "border-border bg-background text-secondary hover:text-foreground"}`}
                      >
                        Feature
                      </button>
                      <button
                        type="button"
                        onClick={() => setType("bug")}
                        aria-pressed={type === "bug"}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${type === "bug" ? "border-primary bg-primary text-white" : "border-border bg-background text-secondary hover:text-foreground"}`}
                      >
                        Bug report
                      </button>
                      <button
                        type="button"
                        onClick={() => setType("ux")}
                        aria-pressed={type === "ux"}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${type === "ux" ? "border-primary bg-primary text-white" : "border-border bg-background text-secondary hover:text-foreground"}`}
                      >
                        UX issue
                      </button>
                    </div>
                  </fieldset>

                  <div className="space-y-2">
                    <label htmlFor="feedback-description" className="text-xs font-medium text-secondary">
                      Description
                    </label>
                    <textarea
                      id="feedback-description"
                      required
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="What would you like us to know?"
                      className="min-h-[120px] w-full resize-none rounded-lg border border-border bg-background p-3 text-sm text-foreground outline-none transition-colors placeholder:text-secondary/60 focus:border-primary"
                    />
                  </div>

                  {error && (
                    <p className="text-sm font-medium text-red-500" role="alert">
                      {error}
                    </p>
                  )}

                  <Button type="submit" className="h-10 w-full gap-2 rounded-lg" disabled={loading}>
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    Submit feedback
                  </Button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
