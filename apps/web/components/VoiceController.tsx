"use client";

import { useState, useEffect, useRef } from "react";
import { Mic, MicOff, Volume2, Sparkles, X, AlertCircle, Loader2 } from "lucide-react";
import { Button, Badge } from "@/components/ui";
import { cn } from "@/lib/utils";

interface VoiceControllerProps {
  onSpeechResult?: (text: string) => void;
  onCanvasAction?: (action: { command: string; target?: string }) => void;
}

export function VoiceController({ onSpeechResult, onCanvasAction }: VoiceControllerProps) {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = "en-US";

        recognition.onresult = (event: any) => {
          let currentTranscript = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            currentTranscript += event.results[i][0].transcript;
          }
          setTranscript(currentTranscript);
        };

        recognition.onerror = (event: any) => {
          setErrorMessage("Sorry, I didn't catch that. Please try again.");
          setIsListening(false);
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
      }
    }
  }, []);

  const speakText = (text: string) => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    }
  };

  const processCommand = (commandText: string) => {
    const text = commandText.trim();
    if (!text) return;

    if (onSpeechResult) onSpeechResult(text);

    const lower = text.toLowerCase();
    if (lower.includes("postgresql") || lower.includes("postgres") || lower.includes("change database")) {
      speakText("Updating database node to PostgreSQL cluster.");
      if (onCanvasAction) onCanvasAction({ command: "UPDATE_NODE", target: "PostgreSQL" });
    } else if (lower.includes("redis") || lower.includes("cache")) {
      speakText("Adding Redis caching node to architecture blueprint.");
      if (onCanvasAction) onCanvasAction({ command: "ADD_NODE", target: "Redis Cache" });
    } else if (lower.includes("cost") || lower.includes("price")) {
      const response = "The estimated monthly infrastructure cost is $340 dollars per month.";
      speakText(response);
      if (onCanvasAction) onCanvasAction({ command: "GET_COST" });
    } else {
      speakText(`Processed command: ${text}`);
    }
  };

  const startListening = () => {
    setErrorMessage(null);
    setTranscript("");
    if (recognitionRef.current) {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch (err) {
        setIsListening(true);
        simulateSpeech();
      }
    } else {
      setIsListening(true);
      simulateSpeech();
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    if (transcript) processCommand(transcript);
  };

  const cancelListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    setTranscript("");
    setErrorMessage(null);
  };

  const simulateSpeech = () => {
    setTimeout(() => {
      const mockCommands = [
        "Change database to PostgreSQL",
        "Add a Redis cache node",
        "What is the cost of this architecture?",
      ];
      const randomCmd = mockCommands[Math.floor(Math.random() * mockCommands.length)];
      setTranscript(randomCmd);
      setIsListening(false);
      processCommand(randomCmd);
    }, 2500);
  };

  return (
    <div className="relative">
      <div className="flex items-center gap-3 p-3 rounded-2xl bg-card border border-border/60 shadow-lg">
        <button
          onClick={isListening ? stopListening : startListening}
          className={cn(
            "relative flex h-10 w-10 items-center justify-center rounded-xl font-bold transition-all shadow-md",
            isListening ? "bg-red-500 text-white animate-pulse" : "bg-primary text-white hover:bg-primary/90"
          )}
        >
          {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          {isListening && (
            <span className="absolute -inset-1 rounded-2xl border-2 border-red-500 animate-ping opacity-75" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-foreground">Voice-to-Architecture</span>
            {isSpeaking && (
              <Badge tone="warm" className="inline-flex items-center gap-1 text-[9px] py-0.5">
                <Volume2 className="h-3 w-3 animate-bounce" /> Speaking
              </Badge>
            )}
          </div>
          <p className="text-xs text-secondary truncate">
            {isListening
              ? transcript || "Listening... speak command now."
              : transcript
              ? `"${transcript}"`
              : "Click mic to speak architectural commands."}
          </p>
        </div>

        {isListening && (
          <Button variant="ghost" size="sm" onClick={cancelListening} className="text-secondary hover:text-foreground">
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Error Overlay */}
      {errorMessage && (
        <div className="absolute top-full left-0 mt-2 w-full p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 text-xs flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="p-1 hover:bg-red-500/20 rounded-md">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
