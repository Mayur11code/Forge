"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Plus,
  Trash2,
  Clock,
  MessageSquare,
  Activity,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Ban,
  Loader2,
} from "lucide-react";
import { listSessionsAction, deleteSessionAction } from "@/app/actions/ai/sessionActions";

export interface SessionListItem {
  id: string;
  status: string;
  currentStep: number;
  createdAt: string;
  updatedAt: string;
  firstMessagePreview: string;
  messageCount: number;
  toolExecutionCount: number;
}

interface AgentSessionDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  orgSlug: string;
  activeSessionId: string | null;
  onSelectSession: (sessionId: string) => void;
  onNewSession: () => void;
}

function getSessionStatusBadge(status: string) {
  switch (status) {
    case "RUNNING":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-yellow-500/30 bg-yellow-500/10 px-2 py-0.5 text-[10px] font-medium text-yellow-400">
          <Activity className="h-2.5 w-2.5 animate-pulse" />
          Running
        </span>
      );
    case "WAITING_CONFIRMATION":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-400">
          <Clock className="h-2.5 w-2.5" />
          Awaiting Approval
        </span>
      );
    case "COMPLETED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
          <CheckCircle2 className="h-2.5 w-2.5" />
          Completed
        </span>
      );
    case "FAILED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-400">
          <XCircle className="h-2.5 w-2.5" />
          Failed
        </span>
      );
    case "CANCELLED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-800/80 px-2 py-0.5 text-[10px] font-medium text-zinc-400">
          <Ban className="h-2.5 w-2.5" />
          Cancelled
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-400">
          {status}
        </span>
      );
  }
}

export function AgentSessionDrawer({
  isOpen,
  onClose,
  orgSlug,
  activeSessionId,
  onSelectSession,
  onNewSession,
}: AgentSessionDrawerProps) {
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;
    setLoading(true);
    setDeleteError(null);

    listSessionsAction(orgSlug)
      .then((res) => {
        if (isMounted && res.success) {
          setSessions(res.data);
        }
      })
      .catch((err) => {
        console.error("Failed to load sessions:", err);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, orgSlug]);

  // Handle escape key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  async function handleDeleteSession(e: React.MouseEvent, sessionId: string) {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this conversation? This action cannot be undone.")) {
      return;
    }
    setDeletingId(sessionId);
    setDeleteError(null);
    try {
      const res = await deleteSessionAction(orgSlug, sessionId);
      if (!res.success) {
        setDeleteError(res.error);
        return;
      }
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSessionId === sessionId) {
        onNewSession();
      }
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Deletion failed.");
    } finally {
      setDeletingId(null);
    }
  }

  if (!isOpen) return null;

  return (
    <div
      data-testid="session-drawer-overlay"
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm transition-opacity"
      onClick={onClose}
    >
      <div
        data-testid="session-drawer"
        className="relative flex h-full w-full max-w-md flex-col border-l border-white/[0.08] bg-[#0c0c12] shadow-2xl transition-transform"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] p-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-blue-400" />
            <h3 className="text-sm font-semibold text-zinc-100">Conversation History</h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              data-testid="new-session-drawer-btn"
              onClick={() => {
                onNewSession();
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-zinc-900/80 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Delete Error Banner */}
        {deleteError && (
          <div className="m-3 flex items-start gap-2 rounded-lg border border-rose-500/20 bg-rose-500/10 p-2.5 text-xs text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
            <span>{deleteError}</span>
          </div>
        )}

        {/* Sessions List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 text-zinc-500 text-xs">
              <Loader2 className="h-5 w-5 animate-spin mb-2" />
              <span>Loading conversations...</span>
            </div>
          ) : sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-zinc-500 text-xs">
              <MessageSquare className="h-8 w-8 mb-2 opacity-40" />
              <p className="font-medium text-zinc-400">No conversations yet</p>
              <p className="mt-1 text-[11px] text-zinc-600">Start a new thread to begin chatting with Forge AI.</p>
            </div>
          ) : (
            sessions.map((s) => {
              const isActive = s.id === activeSessionId;
              const isDeleting = deletingId === s.id;
              return (
                <div
                  key={s.id}
                  data-testid={`session-item-${s.id}`}
                  onClick={() => {
                    onSelectSession(s.id);
                    onClose();
                  }}
                  className={`group relative flex cursor-pointer flex-col rounded-xl border p-3 transition-all ${
                    isActive
                      ? "border-blue-500/40 bg-blue-500/[0.06] shadow-sm"
                      : "border-white/[0.06] bg-zinc-950/40 hover:border-white/10 hover:bg-white/[0.02]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-2 text-xs font-medium text-zinc-200 group-hover:text-white">
                      {s.firstMessagePreview}
                    </p>
                    <button
                      data-testid={`delete-session-btn-${s.id}`}
                      disabled={isDeleting}
                      onClick={(e) => handleDeleteSession(e, s.id)}
                      title="Delete conversation"
                      className="opacity-0 group-hover:opacity-100 p-1 text-zinc-500 hover:text-rose-400 transition-opacity"
                    >
                      {isDeleting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
                    <div className="flex items-center gap-2">
                      {getSessionStatusBadge(s.status)}
                      <span>{s.messageCount} msg{s.messageCount === 1 ? "" : "s"}</span>
                    </div>
                    <span>{new Date(s.updatedAt).toLocaleDateString()}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
