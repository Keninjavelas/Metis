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
        className="fixed bottom-6 right-6 p-4 bg-primary text-white rounded-full shadow-2xl hover:scale-105 transition-transform z-50 flex items-center justify-center"
      >
        <MessageSquare className="h-6 w-6" />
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
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="w-full max-w-md bg-white dark:bg-[#0B0C10] border border-border/40 rounded-[2rem] shadow-2xl overflow-hidden p-8 space-y-6 relative"
            >
              <button
                onClick={() => setIsOpen(false)}
                className="absolute top-6 right-6 p-2 text-secondary hover:bg-secondary/10 rounded-full transition-colors"
              >
                <X className="h-5 w-5" />
              </button>

              {submitted ? (
                <div className="text-center py-10 space-y-3">
                  <div className="w-16 h-16 bg-green-500/10 text-green-500 rounded-full flex items-center justify-center mx-auto mb-4">
                    <MessageSquare className="h-8 w-8" />
                  </div>
                  <h3 className="text-xl font-black uppercase italic">Feedback Received</h3>
                  <p className="text-sm text-secondary">Thank you! Your feedback helps us improve Metis.</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="space-y-2">
                    <h3 className="text-2xl font-black uppercase italic">Provide Feedback</h3>
                    <p className="text-sm text-secondary">Help us shape the future of Metis.</p>
                  </div>

                  <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Feedback Type</label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setType("feature")}
                        className={`px-4 py-2 text-xs font-bold rounded-xl border transition-colors ${type === "feature" ? "bg-primary text-white border-primary" : "border-border/40 hover:bg-secondary/5"}`}
                      >
                        Feature
                      </button>
                      <button
                        type="button"
                        onClick={() => setType("bug")}
                        className={`px-4 py-2 text-xs font-bold rounded-xl border transition-colors ${type === "bug" ? "bg-primary text-white border-primary" : "border-border/40 hover:bg-secondary/5"}`}
                      >
                        Bug Report
                      </button>
                      <button
                        type="button"
                        onClick={() => setType("ux")}
                        className={`px-4 py-2 text-xs font-bold rounded-xl border transition-colors ${type === "ux" ? "bg-primary text-white border-primary" : "border-border/40 hover:bg-secondary/5"}`}
                      >
                        UX Issue
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-widest text-secondary/60">Description</label>
                    <textarea
                      required
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="What's on your mind?"
                      className="w-full min-h-[120px] p-4 rounded-xl bg-secondary/5 border-transparent focus:border-primary/20 focus:bg-transparent outline-none transition-all text-sm resize-none"
                    />
                  </div>

                  {error && (
                    <p className="text-sm font-medium text-red-500" role="alert">
                      {error}
                    </p>
                  )}

                  <Button type="submit" className="w-full rounded-xl gap-2 h-12" disabled={loading}>
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    Submit Feedback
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
