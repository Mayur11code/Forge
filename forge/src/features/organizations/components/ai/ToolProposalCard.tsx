"use client";

import React, { useState } from "react";
import { Check, X, AlertCircle, ShieldAlert, Clock, Loader2 } from "lucide-react";

export interface ToolProposalSummary {
  summary: string;
  fields: Array<{ label: string; value: string }>;
}

export interface ToolProposalCardProps {
  sessionId: string;
  executionId: string;
  toolName: string;
  status: string;
  proposal: ToolProposalSummary | null;
  error?: string | null;
  onDecided?: (action: "confirm" | "cancel") => void;
}

export function ToolProposalCard({
  sessionId,
  executionId,
  toolName,
  status: initialStatus,
  proposal,
  error,
  onDecided,
}: ToolProposalCardProps) {
  const [status, setStatus] = useState(initialStatus);
  const [isLoading, setIsLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const isPending = status === "PENDING_CONFIRMATION";
  const isConfirmed = status === "COMPLETED" || status === "RUNNING" || status === "PENDING";
  const isCancelled = status === "CANCELLED";
  const isExpired = status === "EXPIRED";
  const isFailed = status === "FAILED";

  const getToolDisplayName = (name: string) => {
    switch (name) {
      case "createTask":
        return "Create Task";
      case "updateTask":
        return "Update Task";
      default:
        return name;
    }
  };

  async function handleDecision(decision: "confirm" | "cancel") {
    setIsLoading(true);
    setActionError(null);
    try {
      const endpoint = `/api/agent/session/${sessionId}/executions/${executionId}/${decision}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Failed to ${decision} proposal.`);
      }

      const nextStatus = decision === "confirm" ? "PENDING" : "CANCELLED";
      setStatus(nextStatus);
      onDecided?.(decision);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div
      data-testid="tool-proposal-card"
      className="my-3 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0c0c12]/90 backdrop-blur-xl shadow-lg transition-all"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.02] px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-semibold tracking-wide text-zinc-200">
              Proposed Action: {getToolDisplayName(toolName)}
            </h4>
            <p className="text-[11px] text-zinc-400">
              {proposal?.summary || `Execute registered tool ${toolName}`}
            </p>
          </div>
        </div>

        {/* State Badge */}
        <div>
          {isPending && (
            <span
              data-testid="proposal-status-pending"
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-400"
            >
              <Clock className="h-3 w-3 animate-spin" />
              Awaiting Approval
            </span>
          )}
          {isConfirmed && (
            <span
              data-testid="proposal-status-approved"
              className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400"
            >
              <Check className="h-3 w-3" />
              Approved
            </span>
          )}
          {isCancelled && (
            <span
              data-testid="proposal-status-rejected"
              className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-800/80 px-2.5 py-0.5 text-[11px] font-medium text-zinc-400"
            >
              <X className="h-3 w-3" />
              Declined
            </span>
          )}
          {isExpired && (
            <span
              data-testid="proposal-status-expired"
              className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-400"
            >
              <AlertCircle className="h-3 w-3" />
              Expired
            </span>
          )}
          {isFailed && (
            <span
              data-testid="proposal-status-failed"
              className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-400"
            >
              <AlertCircle className="h-3 w-3" />
              Failed
            </span>
          )}
        </div>
      </div>

      {/* Proposed Fields Table */}
      {proposal?.fields && proposal.fields.length > 0 && (
        <div className="p-4">
          <div className="overflow-hidden rounded-lg border border-white/[0.05] bg-black/40">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.06] bg-white/[0.02] text-zinc-400 font-medium">
                <tr>
                  <th className="px-3 py-2 w-1/3">Field</th>
                  <th className="px-3 py-2">Proposed Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {proposal.fields.map((f, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-3 py-2 font-mono text-[11px] text-zinc-400 capitalize">
                      {f.label}
                    </td>
                    <td className="px-3 py-2 font-medium text-zinc-200">
                      {f.value || <span className="text-zinc-500 italic">None</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {(error || actionError) && (
        <div className="mx-4 mb-3 flex items-start gap-2 rounded-lg border border-rose-500/20 bg-rose-500/10 p-2.5 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{actionError || error}</span>
        </div>
      )}

      {/* Action Footer */}
      {isPending && (
        <div className="flex items-center justify-between border-t border-white/[0.06] bg-white/[0.02] px-4 py-3">
          <p className="text-[11px] text-zinc-400">
            Explicit confirmation required. No mutation will execute without your approval.
          </p>
          <div className="flex items-center gap-2">
            <button
              data-testid="proposal-reject-btn"
              disabled={isLoading}
              onClick={() => handleDecision("cancel")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900/80 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-50 transition-colors"
            >
              {isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />}
              Reject
            </button>
            <button
              data-testid="proposal-approve-btn"
              disabled={isLoading}
              onClick={() => handleDecision("confirm")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow hover:bg-blue-500 disabled:opacity-50 transition-colors"
            >
              {isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
              Approve
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
