"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Check,
  Filter,
  PlayCircle,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Ban,
} from "lucide-react";

export type RunTableRow = {
  id: string;
  workflowId: string;
  workflowName: string;
  status: string;
  triggerSource: string;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  stepCount: number;
};

interface RunsTableProps {
  orgId: string;
  runs: RunTableRow[];
  totalCount: number;
  currentPage: number;
  pageSize: number;
  statusFilter?: string;
  workflowFilter?: string;
  workflows: Array<{ id: string; name: string }>;
}

export function extractTriggerSource(run: {
  triggerDispatch?: { domainEvent?: { eventType?: string } } | null;
  definitionSnapshot?: unknown;
  context?: unknown;
  workflow?: { id?: string; name?: string; eventId?: string | null } | null;
}): { label: string; type: "manual" | "event" | "cron" } {
  if (run.triggerDispatch?.domainEvent?.eventType) {
    return { label: run.triggerDispatch.domainEvent.eventType, type: "event" };
  }
  const ctx = (run.context as Record<string, unknown>) ?? {};
  const trigger = ctx.trigger as { eventId?: string; type?: string } | undefined;
  if (trigger?.eventId) {
    return { label: trigger.eventId, type: "event" };
  }
  if (trigger?.type === "cron") {
    return { label: "Cron Schedule", type: "cron" };
  }
  if (run.workflow?.eventId) {
    return { label: run.workflow.eventId, type: "event" };
  }
  if (run.definitionSnapshot) {
    const snap = run.definitionSnapshot as Record<string, unknown>;
    const def = (snap.definition as Record<string, unknown>) ?? {};
    const nodes = (def.nodes || def.uiNodes) as Array<{ type?: string; data?: { triggerType?: string } }> | undefined;
    const triggerNode = nodes?.find((n) => n.type === "trigger");
    if (triggerNode?.data?.triggerType) {
      return { label: triggerNode.data.triggerType, type: "event" };
    }
  }
  return { label: "Manual", type: "manual" };
}

export function formatDuration(durationMs?: number | null): string {
  if (durationMs === null || durationMs === undefined || durationMs < 0) {
    return "—";
  }
  if (durationMs < 1000) {
    return `${durationMs}ms`;
  }
  const totalSeconds = Math.floor(durationMs / 1000);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;
  if (minutes < 60) {
    return remainingSeconds > 0 ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return remMinutes > 0 ? `${hours}h ${remMinutes}m` : `${hours}h`;
}

export function getStatusBadge(status: string) {
  switch (status) {
    case "RUNNING":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-500/30 bg-yellow-500/10 px-2.5 py-0.5 text-xs font-medium text-yellow-400 animate-pulse">
          <Activity className="h-3 w-3" />
          Running
        </span>
      );
    case "COMPLETED":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
          <CheckCircle2 className="h-3 w-3" />
          Completed
        </span>
      );
    case "FAILED":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-400">
          <XCircle className="h-3 w-3" />
          Failed
        </span>
      );
    case "ROLLING_BACK":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/10 px-2.5 py-0.5 text-xs font-medium text-orange-400 animate-pulse">
          <RotateCcw className="h-3 w-3" />
          Rolling back
        </span>
      );
    case "ROLLED_BACK":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-xs font-medium text-indigo-400">
          <RotateCcw className="h-3 w-3" />
          Rolled back
        </span>
      );
    case "REQUIRES_INTERVENTION":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-400">
          <AlertTriangle className="h-3 w-3" />
          Needs intervention
        </span>
      );
    case "CANCELLED":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-800/80 px-2.5 py-0.5 text-xs font-medium text-zinc-400">
          <Ban className="h-3 w-3" />
          Cancelled
        </span>
      );
    case "PENDING":
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-zinc-400">
          <Clock className="h-3 w-3" />
          Pending
        </span>
      );
  }
}

export default function RunsTable({
  orgId,
  runs,
  totalCount,
  currentPage,
  pageSize,
  statusFilter,
  workflowFilter,
  workflows,
}: RunsTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  function updateParams(newParams: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    for (const [key, value] of Object.entries(newParams)) {
      if (value === null || value === "") {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  function handleCopyRunId(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    e.preventDefault();
    navigator.clipboard?.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="space-y-4">
      {/* Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#0c0c12]/80 p-3 backdrop-blur-xl">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
            <Filter className="h-3.5 w-3.5" />
            <span>Filter:</span>
          </div>

          {/* Status Filter */}
          <select
            data-testid="status-filter"
            value={statusFilter ?? ""}
            onChange={(e) => updateParams({ status: e.target.value || null, page: "1" })}
            className="rounded-lg border border-white/[0.08] bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-zinc-200 outline-none hover:border-white/20 focus:border-blue-500/50"
          >
            <option value="">All Statuses</option>
            <option value="RUNNING">Running</option>
            <option value="COMPLETED">Completed</option>
            <option value="FAILED">Failed</option>
            <option value="ROLLING_BACK">Rolling back</option>
            <option value="ROLLED_BACK">Rolled back</option>
            <option value="REQUIRES_INTERVENTION">Needs intervention</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="PENDING">Pending</option>
          </select>

          {/* Workflow Filter */}
          <select
            data-testid="workflow-filter"
            value={workflowFilter ?? ""}
            onChange={(e) => updateParams({ workflowId: e.target.value || null, page: "1" })}
            className="rounded-lg border border-white/[0.08] bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-zinc-200 outline-none hover:border-white/20 focus:border-blue-500/50"
          >
            <option value="">All Workflows</option>
            {workflows.map((wf) => (
              <option key={wf.id} value={wf.id}>
                {wf.name}
              </option>
            ))}
          </select>

          {(statusFilter || workflowFilter) && (
            <button
              onClick={() => updateParams({ status: null, workflowId: null, page: "1" })}
              className="text-xs text-zinc-400 hover:text-zinc-200 underline underline-offset-4 ml-1"
            >
              Reset filters
            </button>
          )}
        </div>

        <div className="text-xs text-zinc-500">
          Showing <span className="text-zinc-300 font-medium">{runs.length}</span> of{" "}
          <span className="text-zinc-300 font-medium">{totalCount}</span> executions
        </div>
      </div>

      {/* Table Card */}
      <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0c0c12]/90 shadow-[0_12px_36px_rgba(0,0,0,0.5)]">
        {runs.length === 0 ? (
          <div data-testid="empty-state" className="flex flex-col items-center justify-center p-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.02]">
              <PlayCircle className="h-6 w-6 text-zinc-500" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-200">No workflow runs found</h3>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              {statusFilter || workflowFilter
                ? "No executions match the selected filter criteria. Try resetting the filters."
                : "No workflows have executed yet. Trigger a workflow manually or wait for an automated event trigger."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.08] bg-white/[0.02] text-zinc-400 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="px-5 py-3.5">Workflow</th>
                  <th className="px-5 py-3.5">Run ID</th>
                  <th className="px-5 py-3.5">Trigger Source</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Duration</th>
                  <th className="px-5 py-3.5">Started</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {runs.map((run) => (
                  <tr
                    key={run.id}
                    data-testid={`run-row-${run.id}`}
                    onClick={() => router.push(`/org/${orgId}/runs/${run.id}`)}
                    className="cursor-pointer transition-colors hover:bg-white/[0.03] group"
                  >
                    {/* Workflow Name */}
                    <td className="px-5 py-4 font-medium text-zinc-200 group-hover:text-white">
                      <div className="flex items-center gap-2">
                        <Activity className="h-3.5 w-3.5 text-zinc-500 group-hover:text-blue-400 transition-colors" />
                        <span className="truncate max-w-[200px]">{run.workflowName}</span>
                      </div>
                    </td>

                    {/* Run ID with copy */}
                    <td className="px-5 py-4">
                      <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-400 bg-zinc-900/80 px-2 py-0.5 rounded border border-white/[0.05]">
                        <span>{run.id.slice(0, 16)}...</span>
                        <button
                          onClick={(e) => handleCopyRunId(e, run.id)}
                          className="hover:text-zinc-200 transition-colors p-0.5 rounded"
                          title="Copy Run ID"
                        >
                          {copiedId === run.id ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </td>

                    {/* Trigger Source */}
                    <td className="px-5 py-4">
                      <span className="inline-flex items-center rounded-md border border-white/[0.06] bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                        {run.triggerSource}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="px-5 py-4">{getStatusBadge(run.status)}</td>

                    {/* Duration */}
                    <td className="px-5 py-4 font-mono text-zinc-300">
                      {formatDuration(run.durationMs)}
                    </td>

                    {/* Timestamp */}
                    <td className="px-5 py-4 text-zinc-400 whitespace-nowrap">
                      {new Date(run.startedAt).toLocaleString("en-US", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </td>

                    {/* Link */}
                    <td className="px-5 py-4 text-right">
                      <Link
                        href={`/org/${orgId}/runs/${run.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors group-hover:translate-x-0.5"
                      >
                        Inspect
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {totalCount > pageSize && (
          <div className="flex items-center justify-between border-t border-white/[0.06] bg-white/[0.01] px-5 py-3">
            <span className="text-xs text-zinc-500">
              Page <span className="font-medium text-zinc-300">{currentPage}</span> of{" "}
              <span className="font-medium text-zinc-300">{totalPages}</span>
            </span>

            <div className="flex items-center gap-2">
              <button
                disabled={currentPage <= 1}
                onClick={() => updateParams({ page: String(currentPage - 1) })}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>

              <button
                disabled={currentPage >= totalPages}
                onClick={() => updateParams({ page: String(currentPage + 1) })}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
