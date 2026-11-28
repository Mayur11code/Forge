"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import ReactMarkdown from "react-markdown";
import {
  Send,
  Sparkles,
  History,
  Plus,
  Loader2,
  AlertCircle,
  Clock,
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
      step: messages.length,
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempMsg]);
    setSessionStatus("RUNNING");

    try {
      const res = await sendMessageAction(orgSlug, sessionId, trimmed);
      if (!res.success) {
        setSessionError(res.error);
        setSessionStatus("FAILED");
        return;
      }

      if (!sessionId) {
        setSessionId(res.data.sessionId);
        updateSessionUrl(res.data.sessionId);
      }
      // Trigger immediate refresh
      await refreshSession(res.data.sessionId);
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : "Failed to send message.");
      setSessionStatus("FAILED");
    } finally {
      setIsSending(false);
    }
  }

  function handleNewSession() {
    setSessionId(null);
    setMessages([]);
    setToolExecutions([]);
    setClarification(null);
    setSessionStatus("IDLE");
    setSessionError(null);
    updateSessionUrl(null);
  }

  function handleSelectSession(newId: string) {
    setSessionId(newId);
    updateSessionUrl(newId);
    refreshSession(newId);
  }

  return (
    <div
      data-testid="unified-chat-workspace"
      className="flex h-[750px] w-full flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0c0c12]/90 backdrop-blur-2xl shadow-2xl"
    >
      {/* Top Navigation Bar */}
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-white/[0.02] px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-100">Forge AI Assistant</h2>
              {sessionStatus === "RUNNING" && (
                <span className="inline-flex items-center gap-1 rounded-full border border-yellow-500/30 bg-yellow-500/10 px-2 py-0.5 text-[10px] font-medium text-yellow-400">
                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                  Thinking
                </span>
              )}
              {sessionStatus === "WAITING_CONFIRMATION" && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-400">
                  <Clock className="h-2.5 w-2.5" />
                  Waiting on you
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-400">
              Project-aware AI workspace with human-in-the-loop approvals
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            data-testid="chat-history-btn"
            onClick={() => setIsHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900/80 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors"
          >
            <History className="h-3.5 w-3.5" />
            <span>History</span>
          </button>
          <button
            data-testid="new-chat-btn"
            onClick={handleNewSession}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900/80 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Chat</span>
          </button>
        </div>
      </div>

      {/* Transcript Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center px-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.02] text-zinc-400 shadow-inner mb-3">
              <Sparkles className="h-6 w-6 text-blue-400" />
            </div>
            <h3 className="text-base font-semibold text-zinc-200">How can I assist you with Forge?</h3>
            <p className="mt-1 max-w-md text-xs text-zinc-400 leading-relaxed">
              Ask about current task blockers, summarize project progress, explore automation workflows, or draft new tasks and workflows with your approval.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2 max-w-lg w-full text-left">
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
                  className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs text-zinc-300 hover:border-white/20 hover:bg-white/[0.04] transition-all"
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
                className={`flex w-full ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`relative max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-sm ${
                    isUser
                      ? "bg-blue-600 text-white rounded-br-sm"
                      : "border border-white/[0.08] bg-zinc-900/90 text-zinc-200 rounded-bl-sm"
                  }`}
                >
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    {isUser ? "You" : "Forge Assistant"}
                  </div>
                  <div className="prose prose-invert prose-xs max-w-none">
                    <ReactMarkdown>{m.content}</ReactMarkdown>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* Inline Pending Proposals & Reviews */}
        {toolExecutions.map((exec) => {
          if (exec.toolName === "generateWorkflow" && exec.proposalState) {
            const reviewModel = (exec.input as { review?: ProposalReviewModel })?.review;
            if (!reviewModel) return null;
            return (
              <div key={exec.id} className="max-w-[85%]">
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
              <div key={exec.id} className="max-w-[85%]">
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
          <div className="max-w-[85%]">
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
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{sessionError}</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Message Composer */}
      <div className="border-t border-white/[0.08] bg-black/40 p-4">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            data-testid="chat-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Forge AI about tasks, projects, or workflows..."
            disabled={isSending || sessionStatus === "RUNNING"}
            className="flex-1 rounded-xl border border-white/[0.08] bg-zinc-900/90 px-4 py-2.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none hover:border-white/20 focus:border-blue-500/50 disabled:opacity-50 transition-colors"
          />
          <button
            data-testid="chat-send-btn"
            type="submit"
            disabled={isSending || !input.trim() || sessionStatus === "RUNNING"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow hover:bg-blue-500 disabled:opacity-40 transition-colors"
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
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
