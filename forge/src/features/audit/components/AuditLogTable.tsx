// src/features/audit/components/AuditLogTable.tsx
"use client";

import React, { useState, useEffect, useCallback } from "react";
import { getAuditLogsAction } from "@/app/actions/audit/getAuditLogs";
import type {
  AuditLogEntry,
  AuditEventCategory,
  AuditEventStatus,
} from "@/lib/audit/service";
import {
  ShieldAlert,
  ShieldCheck,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Search,
  Filter,
  RefreshCw,
  Clock,
  User,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Code2,
} from "lucide-react";

interface AuditLogTableProps {
  orgId: string;
}

export function AuditLogTable({ orgId }: AuditLogTableProps) {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [actorQuery, setActorQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<AuditEventCategory | "ALL">("ALL");
  const [selectedStatus, setSelectedStatus] = useState<AuditEventStatus | "ALL">("ALL");

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalEntries, setTotalEntries] = useState(0);

  // Inspection modal
  const [inspectedEntry, setInspectedEntry] = useState<AuditLogEntry | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAuditLogsAction({
        orgId,
        actor: actorQuery.trim() || undefined,
        eventCategory: selectedCategory === "ALL" ? undefined : selectedCategory,
        status: selectedStatus === "ALL" ? undefined : selectedStatus,
        page,
        pageSize,
      });

      setEntries(res.entries);
      setTotalPages(res.totalPages);
      setTotalEntries(res.total);
    } catch (err) {
      console.error("[FETCH_AUDIT_LOGS_ERROR]:", err);
      setError(err instanceof Error ? err.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [orgId, actorQuery, selectedCategory, selectedStatus, page, pageSize]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  // Handle filter changes (resets page to 1)
  function handleFilterChange(callback: () => void) {
    setPage(1);
    callback();
  }

  function getStatusBadge(status: AuditEventStatus) {
    switch (status) {
      case "SUCCESS":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3 h-3" />
            SUCCESS
          </span>
        );
      case "FAILED":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <XCircle className="w-3 h-3" />
            FAILED
          </span>
        );
      case "COMPENSATED":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20">
            <RotateCcw className="w-3 h-3" />
            COMPENSATED
          </span>
        );
      case "SECURITY_BLOCKED":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <ShieldAlert className="w-3 h-3" />
            SECURITY_BLOCKED
          </span>
        );
      case "RETRYING":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <RefreshCw className="w-3 h-3 animate-spin" />
            RETRYING
          </span>
        );
      case "PENDING":
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-zinc-800 text-zinc-400 border border-zinc-700">
            <Clock className="w-3 h-3" />
            PENDING
          </span>
        );
    }
  }

  function getCategoryBadge(category: AuditEventCategory) {
    switch (category) {
      case "SECURITY_EVENT":
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-rose-950/40 text-rose-300 border border-rose-800/50">
            SECURITY
          </span>
        );
      case "SAGA_COMPENSATION":
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-purple-950/40 text-purple-300 border border-purple-800/50">
            COMPENSATION
          </span>
        );
      case "OPERATOR_CONTROL":
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-blue-950/40 text-blue-300 border border-blue-800/50">
            OPERATOR
          </span>
        );
      case "WORKFLOW_EXECUTION":
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-zinc-900 text-zinc-300 border border-zinc-800">
            EXECUTION
          </span>
        );
    }
  }

  function formatTime(iso: string) {
    try {
      const d = new Date(iso);
      return d.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });
    } catch {
      return iso;
    }
  }

  return (
    <div className="space-y-4">
      {/* Filters & Control Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between p-4 rounded-xl border border-white/[0.08] bg-[#0c0c12]/80 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          {/* Actor search */}
          <div className="relative min-w-[200px] flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              placeholder="Filter by actor..."
              value={actorQuery}
              onChange={(e) => handleFilterChange(() => setActorQuery(e.target.value))}
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-950 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-700"
            />
          </div>

          {/* Event Category dropdown */}
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-zinc-500" />
            <select
              aria-label="Event Category Filter"
              value={selectedCategory}
              onChange={(e) =>
                handleFilterChange(() => setSelectedCategory(e.target.value as AuditEventCategory | "ALL"))
              }
              className="px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-950 text-xs text-zinc-300 focus:outline-none focus:border-zinc-700"
            >
              <option value="ALL">All Categories</option>
              <option value="WORKFLOW_EXECUTION">Workflow Execution</option>
              <option value="SAGA_COMPENSATION">Saga Compensation</option>
              <option value="OPERATOR_CONTROL">Operator Control</option>
              <option value="SECURITY_EVENT">Security Event</option>
            </select>
          </div>

          {/* Status dropdown */}
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Status Filter"
              value={selectedStatus}
              onChange={(e) =>
                handleFilterChange(() => setSelectedStatus(e.target.value as AuditEventStatus | "ALL"))
              }
              className="px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-950 text-xs text-zinc-300 focus:outline-none focus:border-zinc-700"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUCCESS">Success</option>
              <option value="FAILED">Failed</option>
              <option value="COMPENSATED">Compensated</option>
              <option value="SECURITY_BLOCKED">Security Blocked</option>
              <option value="RETRYING">Retrying</option>
              <option value="PENDING">Pending</option>
            </select>
          </div>
        </div>

        {/* Refresh & Count */}
        <div className="flex items-center justify-between md:justify-end gap-3 pt-2 md:pt-0 border-t md:border-t-0 border-zinc-800/80">
          <span className="text-[11px] font-mono text-zinc-500">
            {totalEntries} {totalEntries === 1 ? "record" : "records"}
          </span>
          <button
            onClick={() => void fetchLogs()}
            disabled={loading}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-800 hover:border-zinc-700 bg-zinc-900/60 hover:bg-zinc-800 text-xs text-zinc-300 transition-colors"
            title="Refresh logs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-cyan-400" : ""}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="flex items-center justify-between p-3 rounded-xl border border-rose-800/80 bg-rose-950/30 text-rose-300 text-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={() => void fetchLogs()}
            className="px-2 py-0.5 rounded bg-rose-800 hover:bg-rose-700 text-white font-mono text-[11px]"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Table / Feed */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0c0c12]/90 backdrop-blur-md overflow-hidden shadow-2xl">
        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center space-y-3 text-zinc-500">
            <RefreshCw className="w-6 h-6 animate-spin text-zinc-400" />
            <span className="text-xs font-mono">Loading organizational execution logs...</span>
          </div>
        ) : entries.length === 0 ? (
          <div className="p-12 flex flex-col items-center justify-center text-center space-y-2">
            <div className="p-3 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-500">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-200">No audit events found</h3>
            <p className="text-xs text-zinc-500 max-w-sm">
              No execution records, saga compensations, or security incidents match the selected filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-800/80 bg-zinc-950/60 text-zinc-400 font-mono text-[11px]">
                  <th className="py-3 px-4 font-medium">Timestamp</th>
                  <th className="py-3 px-4 font-medium">Actor</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Event Type</th>
                  <th className="py-3 px-4 font-medium">Entity</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Message</th>
                  <th className="py-3 px-4 font-medium text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/50">
                {entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-zinc-900/40 transition-colors group"
                  >
                    <td className="py-3 px-4 font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                      {formatTime(entry.timestamp)}
                    </td>
                    <td className="py-3 px-4 text-zinc-300 font-medium whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3 h-3 text-zinc-500 shrink-0" />
                        <span className="truncate max-w-[130px]">{entry.actor}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {getCategoryBadge(entry.eventCategory)}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-zinc-300 whitespace-nowrap">
                      {entry.eventType}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                      {entry.entityType ? (
                        <span title={entry.entityId ?? undefined}>
                          {entry.entityType}
                          {entry.entityId && (
                            <span className="text-zinc-600 ml-1">
                              #{entry.entityId.slice(0, 6)}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {getStatusBadge(entry.status)}
                    </td>
                    <td className="py-3 px-4 text-zinc-300 max-w-xs md:max-w-md truncate" title={entry.message}>
                      {entry.message}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {entry.metadata ? (
                        <button
                          onClick={() => setInspectedEntry(entry)}
                          className="px-2 py-0.5 rounded border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 text-[10px] font-mono transition-colors"
                        >
                          Payload
                        </button>
                      ) : (
                        <span className="text-zinc-600 text-[11px]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between p-4 border-t border-zinc-800/80 bg-zinc-950/40 text-xs font-mono text-zinc-400">
            <div>
              Page {page} of {totalPages}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="p-1 rounded border border-zinc-800 hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-300 transition-colors"
                title="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                className="p-1 rounded border border-zinc-800 hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-300 transition-colors"
                title="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Metadata Detail Drawer / Dialog */}
      {inspectedEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-2xl rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-semibold text-zinc-100">
                  Audit Payload · {inspectedEntry.eventType}
                </h3>
              </div>
              <button
                onClick={() => setInspectedEntry(null)}
                className="p-1 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs text-zinc-400">
              <p><strong className="text-zinc-200">Event ID:</strong> {inspectedEntry.id}</p>
              <p><strong className="text-zinc-200">Actor:</strong> {inspectedEntry.actor}</p>
              <p><strong className="text-zinc-200">Summary:</strong> {inspectedEntry.message}</p>
            </div>

            <div className="flex-1 overflow-auto rounded-lg bg-zinc-900/60 border border-zinc-800/80 p-3 font-mono text-xs text-zinc-300">
              <pre>{JSON.stringify(inspectedEntry.metadata, null, 2)}</pre>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-zinc-800 text-[11px] font-mono text-zinc-500">
              <span>All secrets and credentials have been redacted.</span>
              <button
                onClick={() => setInspectedEntry(null)}
                className="px-3 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
