"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import ReactMarkdown from "react-markdown";
import {
  Send,
  History,
  Plus,
  Loader2,
  AlertCircle,
  Clock,
  Terminal,
  Activity,
} from "lucide-react";

import {
  sendMessageAction,
  getSessionStateAction,
} from "@/app/actions/ai/sessionActions";
import { ToolProposalCard } from "./ToolProposalCard";
import { ProposalReviewCard, type ProposalReviewState } from "./ProposalReviewCard";
import type { ProposalReviewModel } from "@/lib/ai/agent/services/proposal-review";
import { ClarificationRequestCard } from "./ClarificationRequestCard";
import { AgentSessionDrawer } from "./AgentSessionDrawer";

import type { MissingUserInputField } from "@/lib/ai/agent/tools/shared-output";

interface MessageItem {
  id: string;
  step: number;
  role: string;
  content: string;
  toolCallId?: string | null;
  createdAt: string;
}

interface ToolExecutionItem {
  id: string;
  toolCallId: string;
  toolName: string;
  input: unknown;
  status: string;
  error: string | null;
  proposalState?: string | null;
  proposal: { summary: string; fields: Array<{ label: string; value: string }> } | null;
}

interface ClarificationItem {
  interactionId: string;
  correlationId: string | null;
  toolName: string;
  fields: MissingUserInputField[];
}

export function UnifiedChatWorkspace({ orgSlug }: { orgSlug: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const urlSessionId = searchParams?.get("sessionId") || null;
  const [sessionId, setSessionId] = useState<string | null>(urlSessionId);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [toolExecutions, setToolExecutions] = useState<ToolExecutionItem[]>([]);
  const [clarification, setClarification] = useState<ClarificationItem | null>(null);
  const [sessionStatus, setSessionStatus] = useState<string>("IDLE");
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // Progressive Stage Telemetry for AI Reasoning
  const [aiStage, setAiStage] = useState<number>(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const updateSessionUrl = useCallback(
    (newSessionId: string | null) => {
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      if (newSessionId) {
        params.set("sessionId", newSessionId);
      } else {
        params.delete("sessionId");
      }
      router.replace(`${pathname}?${params.toString()}`);
    },
    [pathname, router, searchParams]
  );

  // Auto-populate query if redirected from global search with ?q=
  useEffect(() => {
    const q = searchParams?.get("q");
    if (q) {
      setInput(q);
    }
  }, [searchParams]);

  // Cycle through progressive stages when AI is reasoning
  useEffect(() => {
    let stageInterval: NodeJS.Timeout | null = null;
    if (sessionStatus === "RUNNING" || isSending) {
      setAiStage(1);
      stageInterval = setInterval(() => {
        setAiStage((prev) => (prev < 3 ? prev + 1 : prev));
      }, 2000);
    } else {
      setAiStage(0);
    }
    return () => {
      if (stageInterval) clearInterval(stageInterval);
    };
  }, [sessionStatus, isSending]);

  const getStageDescription = () => {
    switch (aiStage) {
      case 1:
        return "[STAGE 1/3] Scanning project perimeter & tenant memory...";
      case 2:
        return "[STAGE 2/3] Evaluating tool contracts & resolving state...";
      case 3:
        return "[STAGE 3/3] Synthesizing neural response stream...";
      default:
        return "Reasoning in progress...";
    }
  };

  // Load session state
  const refreshSession = useCallback(
    async (idToLoad: string) => {
      try {
        const res = await getSessionStateAction(orgSlug, idToLoad);
        if (res.success) {
          setSessionStatus(res.data.status);
          setSessionError(res.data.error);
          setMessages(res.data.messages);
          setToolExecutions(res.data.toolExecutions);
          setClarification(res.data.clarification);
        }
      } catch (err) {
        console.error("Failed to refresh session:", err);
      }
    },
    [orgSlug]
  );

  // Sync state on URL session id change
  useEffect(() => {
    if (urlSessionId) {
      setSessionId(urlSessionId);
      refreshSession(urlSessionId);
    } else {
      setSessionId(null);
      setMessages([]);
      setToolExecutions([]);
      setClarification(null);
      setSessionStatus("IDLE");
      setSessionError(null);
    }
  }, [urlSessionId, refreshSession]);

  // Polling loop while session is actively RUNNING
  useEffect(() => {
    if (!sessionId || sessionStatus !== "RUNNING") return;

    const timer = setInterval(() => {
      refreshSession(sessionId);
    }, 2000);

    return () => clearInterval(timer);
  }, [sessionId, sessionStatus, refreshSession]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, toolExecutions, clarification, scrollToBottom]);

  // Handle message submission
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;

    setInput("");
    setIsSending(true);

    // Optimistically add user message
    const tempMsg: MessageItem = {
      id: `temp-${Date.now()}`,
      step: messages.length + 1,
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempMsg]);

    try {
      const res = await sendMessageAction(orgSlug, sessionId, trimmed);

      if (res.success) {
        if (!sessionId && res.data.sessionId) {
          setSessionId(res.data.sessionId);
          updateSessionUrl(res.data.sessionId);
        }
        await refreshSession(res.data.sessionId);
      } else {
        setSessionError(res.error || "Failed to deliver message.");
      }
    } catch (err) {
      console.error("Error sending message:", err);
      setSessionError("Network error while transmitting instruction.");
    } finally {
      setIsSending(false);
    }
  }

  const handleSelectSession = (id: string) => {
    setSessionId(id);
    updateSessionUrl(id);
    refreshSession(id);
  };

  const handleNewSession = () => {
    setSessionId(null);
    updateSessionUrl(null);
    setMessages([]);
    setToolExecutions([]);
    setClarification(null);
    setSessionStatus("IDLE");
    setSessionError(null);
  };

  return (
    <div
      data-testid="unified-chat-workspace"
      className="flex h-[calc(100vh-9.5rem)] min-h-[580px] w-full flex-col relative select-none"
    >
      {/* Top Header Bar - Minimalist Noir Monogram & Telemetry */}
      <div className="flex items-center justify-between border-b border-white/[0.06] bg-transparent pb-4 shrink-0">
        <div className="flex items-center gap-3.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900/90 border border-white/[0.1] text-zinc-200 font-mono text-[11px] font-bold shadow-sm">
            F//AI
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-light tracking-tight text-white">Forge Intelligence Studio</h2>
              {sessionStatus === "RUNNING" && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.06] px-2.5 py-0.5 text-[9px] font-mono font-medium text-zinc-300 uppercase tracking-widest">
                  <span className="w-1.5 h-1.5 rounded-full bg-zinc-200 animate-pulse" />
                  Reasoning
                </span>
              )}
              {sessionStatus === "WAITING_CONFIRMATION" && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 text-[9px] font-mono text-amber-300 uppercase tracking-widest">
                  <Clock className="h-2.5 w-2.5" />
                  Human Approval Pending
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-500 font-light mt-0.5">
              Tenant-scoped AI execution engine with human-in-the-loop approvals
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            data-testid="chat-history-btn"
            onClick={() => setIsHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-zinc-900/50 hover:bg-zinc-800/80 px-3 py-1.5 text-xs font-mono text-zinc-300 hover:text-white transition-all"
          >
            <History className="h-3.5 w-3.5" />
            <span>History</span>
          </button>
          <button
            data-testid="new-chat-btn"
            onClick={handleNewSession}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-zinc-900/50 hover:bg-zinc-800/80 px-3 py-1.5 text-xs font-mono text-zinc-300 hover:text-white transition-all"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Session</span>
          </button>
        </div>
      </div>

      {/* Transcript Body - Fluid, Open, Borderless Flow */}
      <div className="flex-1 overflow-y-auto py-6 space-y-5 custom-scrollbar">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center px-4 max-w-xl mx-auto my-auto animate-in fade-in duration-300">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-zinc-900/60 text-zinc-300 font-mono text-xs font-bold shadow-inner mb-4">
              [ F ]
            </div>
            <h3 className="text-xl font-extralight tracking-tight text-white">How can I assist you with Forge?</h3>
            <p className="mt-2 text-xs text-zinc-400 font-light leading-relaxed max-w-md">
              Inspect live task blockers, query active workflow execution graphs, or draft automated mutations with your confirmation.
            </p>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
              {[
                "What are the highest priority tasks currently in progress?",
                "Summarize our active workflows and recent executions.",
                "Create a high-priority task for database indexing.",
                "Design a workflow to auto-assign urgent tasks.",
              ].map((promptText, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setInput(promptText);
                  }}
                  className="rounded-xl border border-white/[0.06] bg-zinc-900/20 p-3.5 text-xs text-zinc-400 font-light hover:border-white/[0.14] hover:bg-zinc-900/40 hover:text-zinc-200 transition-all"
                >
                  &ldquo;{promptText}&rdquo;
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.role === "user";
            return (
              <div
                key={m.id}
                className={`flex w-full animate-in fade-in slide-in-from-bottom-2 duration-300 ease-out ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`relative max-w-[85%] text-xs leading-relaxed transition-all ${
                    isUser
                      ? "rounded-2xl rounded-br-sm bg-zinc-100 text-zinc-950 font-sans px-4.5 py-3 shadow-[0_4px_25px_rgba(255,255,255,0.06)]"
                      : "rounded-2xl rounded-bl-sm border border-white/[0.08] bg-[#0c0c10]/80 text-zinc-200 px-5 py-4 backdrop-blur-xl shadow-sm"
                  }`}
                >
                  <div
                    className={`mb-1.5 text-[9px] font-mono tracking-widest uppercase font-medium ${
                      isUser ? "text-zinc-500" : "text-zinc-400 flex items-center gap-1.5"
                    }`}
                  >
                    {!isUser && <Terminal className="w-3 h-3 text-zinc-400" />}
                    <span>{isUser ? "You" : "Forge Assistant"}</span>
                  </div>
                  <div className={`prose prose-xs max-w-none ${isUser ? "prose-zinc text-zinc-950 font-medium" : "prose-invert text-zinc-200 font-light"}`}>
                    <ReactMarkdown>{m.content}</ReactMarkdown>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* Real-time Dynamic AI Stage Progress Indicator */}
        {(sessionStatus === "RUNNING" || isSending) && (
          <div className="flex w-full justify-start animate-in fade-in slide-in-from-bottom-2 duration-200">
            <div className="rounded-2xl rounded-bl-sm border border-white/[0.08] bg-[#0c0c10]/70 p-4 max-w-[80%] space-y-2.5 backdrop-blur-md">
              <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-300 uppercase tracking-wider">
                <Activity className="w-3.5 h-3.5 text-zinc-400 animate-pulse" />
                <span>{getStageDescription()}</span>
              </div>
              <div className="flex items-center gap-1.5 pt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-300 animate-bounce [animation-delay:-0.3s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-300 animate-bounce [animation-delay:-0.15s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-300 animate-bounce" />
              </div>
            </div>
          </div>
        )}

        {/* Inline Pending Proposals & Reviews */}
        {toolExecutions.map((exec) => {
          if (exec.toolName === "generateWorkflow" && exec.proposalState) {
            const reviewModel = (exec.input as { review?: ProposalReviewModel })?.review;
            if (!reviewModel) return null;
            return (
              <div key={exec.id} className="max-w-[85%] animate-in fade-in slide-in-from-bottom-2 duration-300">
                <ProposalReviewCard
                  sessionId={sessionId!}
                  interactionId={exec.id}
                  state={exec.proposalState as ProposalReviewState}
                  review={reviewModel}
                  onDecided={() => refreshSession(sessionId!)}
                />
              </div>
            );
          }

          if (exec.toolName === "createTask" || exec.toolName === "updateTask") {
            return (
              <div key={exec.id} className="max-w-[85%] animate-in fade-in slide-in-from-bottom-2 duration-300">
                <ToolProposalCard
                  sessionId={sessionId!}
                  executionId={exec.id}
                  toolName={exec.toolName}
                  status={exec.status}
                  proposal={exec.proposal}
                  error={exec.error}
                  onDecided={() => refreshSession(sessionId!)}
                />
              </div>
            );
          }

          return null;
        })}

        {/* Inline Clarification Prompt */}
        {clarification && (
          <div className="max-w-[85%] animate-in fade-in slide-in-from-bottom-2 duration-300">
            <ClarificationRequestCard
              sessionId={sessionId!}
              interactionId={clarification.interactionId}
              correlationId={clarification.correlationId}
              fields={clarification.fields}
              onAnswered={() => refreshSession(sessionId!)}
            />
          </div>
        )}

        {/* Global Error Banner */}
        {sessionError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300 font-mono">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{sessionError}</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Floating Minimalist Message Composer Dock */}
      <div className="pt-3 shrink-0">
        <form onSubmit={handleSubmit} className="relative flex items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-zinc-900/40 backdrop-blur-2xl px-4 py-2 focus-within:border-white/[0.2] focus-within:bg-zinc-900/60 shadow-[0_10px_40px_rgba(0,0,0,0.6)] transition-all">
          <input
            data-testid="chat-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Instruct Forge AI on tasks, project queries, or automated workflows..."
            disabled={isSending || sessionStatus === "RUNNING"}
            className="flex-1 py-1 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 bg-transparent outline-none disabled:opacity-40"
          />
          <button
            data-testid="chat-send-btn"
            type="submit"
            disabled={isSending || !input.trim() || sessionStatus === "RUNNING"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 shadow-[0_0_15px_rgba(255,255,255,0.15)] disabled:opacity-20 transition-all active:scale-[0.95]"
            title="Send Message"
          >
            {isSending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
          </button>
        </form>
      </div>

      {/* History Slide-Over Drawer */}
      <AgentSessionDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        orgSlug={orgSlug}
        activeSessionId={sessionId}
        onSelectSession={handleSelectSession}
        onNewSession={handleNewSession}
      />
    </div>
  );
}
