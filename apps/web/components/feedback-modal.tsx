"use client";

import { useState } from "react";
import { Loader2, MessageSquare, X } from "lucide-react";
import { Button } from "@/components/ui";
import { AnimatePresence, motion } from "framer-motion";
import { fetchClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";

const TYPES = [
  { value: "feature", label: "Feature" },
  { value: "bug", label: "Bug report" },
  { value: "ux", label: "UX issue" },
] as const;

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
        className="fixed bottom-24 right-6 z-50 flex h-12 w-12 items-center justify-center border border-foreground bg-foreground text-background shadow-plate transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground"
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
            className="fixed inset-0 z-[100] flex items-center justify-center bg-background/85 p-6 backdrop-blur-md"
          >
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="relative max-h-[90vh] w-full max-w-md overflow-y-auto border border-border bg-background p-6 shadow-2xl"
            >
              <button
                onClick={() => setIsOpen(false)}
                className="absolute right-4 top-4 text-secondary transition-colors hover:text-foreground"
                aria-label="Close feedback form"
              >
                <X className="h-5 w-5" />
              </button>

              {submitted ? (
                <div className="space-y-3 py-10 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center border border-accent/40 text-accent">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <h3 className="font-display text-3xl leading-none text-foreground">Received.</h3>
                  <p className="text-sm text-secondary">Thank you. Your feedback helps us improve Metis.</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="space-y-2 pr-8">
                    <p className="font-mono text-2xs uppercase tracking-[0.18em] text-primary">Feedback / 001</p>
                    <h3 className="font-display text-3xl leading-none text-foreground">Send feedback.</h3>
                    <p className="text-sm text-secondary">Tell us what is working and what is not.</p>
                  </div>

                  <fieldset className="space-y-2">
                    <legend className="field-label">Feedback type</legend>
                    <div className="flex flex-wrap gap-2">
                      {TYPES.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => setType(option.value)}
                          aria-pressed={type === option.value}
                          className={cn(
                            "border px-2.5 py-1.5 font-mono text-2xs uppercase tracking-[0.12em] transition-colors",
                            type === option.value
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border text-secondary hover:border-foreground hover:text-foreground"
                          )}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  <div>
                    <label htmlFor="feedback-description" className="field-label">
                      Description
                    </label>
                    <textarea
                      id="feedback-description"
                      required
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="What would you like us to know?"
                      className="min-h-[130px] w-full resize-none border border-border bg-background p-3 text-sm text-foreground outline-none transition-colors placeholder:text-secondary/50 focus:border-foreground"
                    />
                  </div>

                  {error && (
                    <p className="border border-primary/30 bg-primary/5 px-3 py-2 text-sm text-primary" role="alert">
                      {error}
                    </p>
                  )}

                  <Button type="submit" className="w-full gap-2" disabled={loading}>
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
