"use client";

import React, { useState, memo, useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  ShieldAlert,
  ChevronRight,
} from "lucide-react";
import WorkflowLiveViewer from "./WorkflowLiveViewer";
import StepInspectorDrawer, {
  type StepRunDetail,
} from "./StepInspectorDrawer";
import type { AppNode, AppEdge } from "@/lib/workflow-types/workflow";
import { cancelWorkflowRun, retryWorkflowRun } from "@/app/actions/workflows/operatorActions";
import { getStatusBadge } from "../RunsTable";

const MemoizedLiveViewer = memo(WorkflowLiveViewer);

interface Props {
  runId: string;
  orgId: string;
  workflowName?: string;
  initialNodes: AppNode[];
  initialEdges: AppEdge[];
  initialStatus: string;
  initialStepRuns?: StepRunDetail[];
  userRole?: string;
  snapshotTampered?: boolean;
}

export default function WorkflowRunDashboard({
  runId,
  orgId,
  workflowName = "Workflow Execution",
  initialNodes,
  initialEdges,
  initialStatus,
  initialStepRuns = [],
  userRole = "MEMBER",
  snapshotTampered = false,
}: Props) {
  const [liveNodes, setLiveNodes] = useState(initialNodes);
  const [stepRuns, setStepRuns] = useState<StepRunDetail[]>(initialStepRuns);
  const [currentRunStatus, setCurrentRunStatus] = useState(initialStatus);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);

  // Cancellation modal state
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // Retry state
  const [isRetrying, setIsRetrying] = useState(false);

  const canOperate = userRole === "ADMIN" || userRole === "MANAGER";

  // Derived counts from live nodes
  const completedCount = liveNodes.filter((n) =>
    ["SUCCESS", "COMPENSATED"].includes(n.data.executionStatus ?? "")
  ).length;

  const runningCount = liveNodes.filter(
    (n) => n.data.executionStatus === "RUNNING"
  ).length;

  const failedCount = liveNodes.filter((n) =>
    ["FAILED", "COMPENSATION_FAILED"].includes(n.data.executionStatus ?? "")
  ).length;

  const hasCompensatedFailure = stepRuns.some(
    (s) => s.status === "COMPENSATION_FAILED"
  );

  const liveStatus =
    currentRunStatus === "CANCELLED" || currentRunStatus === "ROLLING_BACK"
      ? currentRunStatus
      : hasCompensatedFailure
      ? "REQUIRES_INTERVENTION"
      : failedCount > 0
      ? "FAILED"
      : runningCount > 0
      ? "RUNNING"
      : completedCount === liveNodes.length && liveNodes.length > 0
      ? "COMPLETED"
      : currentRunStatus;

  const isTerminal = ["COMPLETED", "FAILED", "CANCELLED", "REQUIRES_INTERVENTION"].includes(
    liveStatus
  );

  const isCancellable = canOperate && !isTerminal && liveStatus !== "ROLLING_BACK";

  // Timeline list merging live node status with step run metadata
  const timeline = useMemo(() => {
    return liveNodes.map((node) => {
      const existing = stepRuns.find((sr) => sr.stepId === node.id);
      const isAction = node.type === "action";
      const actionType = isAction ? (node.data as { actionType?: string }).actionType : undefined;
      return {
        id: node.id,
        label: node.data.label || node.id,
        kind: node.type === "trigger" ? "TRIGGER" : "ACTION",
        actionId: actionType,
        status: node.data.executionStatus ?? existing?.status ?? "PENDING",
        attempts: existing?.attempts ?? 0,
        compensationAttempts: existing?.compensationAttempts ?? 0,
        durationMs: existing?.durationMs ?? null,
      };
    });
  }, [liveNodes, stepRuns]);

  // Selected step object for the inspector drawer
  const selectedStep = useMemo(() => {
    if (!selectedStepId) return null;
    const existing = stepRuns.find((sr) => sr.stepId === selectedStepId);
    const matchingNode = liveNodes.find((n) => n.id === selectedStepId);

    if (existing) {
      return {
        ...existing,
        status: matchingNode?.data.executionStatus ?? existing.status,
      };
    }

    if (matchingNode) {
      const isAction = matchingNode.type === "action";
      const actionType = isAction
        ? (matchingNode.data as { actionType?: string }).actionType
        : undefined;
      return {
        id: `virtual-${selectedStepId}`,
        stepId: selectedStepId,
        status: matchingNode.data.executionStatus ?? "PENDING",
        label: matchingNode.data.label,
        actionId: actionType,
        kind: matchingNode.type === "trigger" ? "TRIGGER" : "ACTION",
        attempts: 0,
        compensationAttempts: 0,
        inputs: null,
        outputs: null,
        error: null,
        startedAt: null,
        completedAt: null,
        durationMs: null,
      };
    }

    return null;
  }, [selectedStepId, stepRuns, liveNodes]);

  // Operator Action: Cancel workflow run
  async function handleCancelRun() {
    setIsCancelling(true);
    setCancelError(null);
    try {
      const res = await cancelWorkflowRun({
        runId,
        orgId,
        reason: cancelReason.trim() || "Operator cancelled from Run Center",
      });

      if (!res.success) {
        setCancelError(res.error);
        return;
      }

      setCurrentRunStatus(res.status);
      setCancelModalOpen(false);
      setCancelReason("");
    } catch (err: unknown) {
      setCancelError(err instanceof Error ? err.message : "Failed to cancel run");
    } finally {
      setIsCancelling(false);
    }
  }

  // Operator Action: Retry failed step
  async function handleRetryStep(stepId: string, confirmIrreversible?: boolean) {
    if (!canOperate) {
      throw new Error("Admin or Manager role required to retry steps.");
    }
    if (snapshotTampered) {
      throw new Error("Cannot retry step: Execution snapshot failed integrity validation.");
    }

    setIsRetrying(true);
    try {
      const res = await retryWorkflowRun({
        runId,
        stepId,
        orgId,
        confirmIrreversible,
      });

      if (!res.success) {
        throw new Error(res.error);
      }

      // Update local state to reflect PENDING
      setStepRuns((prev) =>
        prev.map((sr) =>
          sr.stepId === stepId
            ? { ...sr, status: "PENDING", error: null }
            : sr
        )
      );

      setLiveNodes((prev) =>
        prev.map((n) =>
          n.id === stepId
            ? ({
                ...n,
                data: {
                  ...n.data,
                  executionStatus: "PENDING",
                },
              } as AppNode)
            : n
        )
      );

      setCurrentRunStatus("RUNNING");
    } finally {
      setIsRetrying(false);
    }
  }

  return (
    <div className="flex h-screen w-full flex-col bg-[#09090B] text-zinc-100 overflow-hidden">
      {/* Top Header Glass Bar */}
      <header className="relative z-20 flex h-16 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#0c0c12]/80 px-6 backdrop-blur-xl">
        <div className="flex items-center gap-4">
          <Link
            href={`/org/${orgId}/runs`}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:bg-white/[0.06] hover:text-white transition-all"
            title="Back to Run History"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-sm font-semibold text-white tracking-tight">
                {workflowName}
              </h1>
              {getStatusBadge(liveStatus)}
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-500">
              <span>Run ID:</span>
              <span className="text-zinc-400 font-mono">{runId}</span>
            </div>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-3">
          {snapshotTampered && (
            <div className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300">
              <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
              <span>Snapshot Compromised</span>
            </div>
          )}

          {isCancellable && (
            <button
              onClick={() => setCancelModalOpen(true)}
              data-testid="cancel-run-button"
              className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 hover:text-rose-200 transition-all shadow-sm shadow-rose-950/20"
            >
              <Ban className="h-3.5 w-3.5" />
              <span>Cancel Run</span>
            </button>
          )}

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-400 font-mono">
            {liveNodes.length} Steps
          </div>
        </div>
      </header>

      {/* Snapshot Tampered Alert Banner (if applicable) */}
      {snapshotTampered && (
        <div className="flex items-center gap-3 border-b border-rose-500/30 bg-rose-500/10 px-6 py-2.5 text-xs text-rose-200">
          <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
          <span>
            <strong>Security Alert:</strong> This workflow run definition snapshot failed cryptographic hash verification.
            Execution definition integrity cannot be established. Operator retries are blocked for safety.
          </span>
        </div>
      )}

      {/* Main Workspace Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar: Timeline & Stats */}
        <aside className="w-[340px] shrink-0 border-r border-white/[0.08] bg-[#0c0c12]/60 p-5 overflow-y-auto flex flex-col justify-between">
          <div className="space-y-5">
            {/* Run Metrics Summary */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-center">
                <span className="block text-[10px] uppercase tracking-wider text-zinc-500">Nodes</span>
                <span className="text-base font-semibold text-zinc-200">{liveNodes.length}</span>
              </div>
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-center">
                <span className="block text-[10px] uppercase tracking-wider text-emerald-400/80">Completed</span>
                <span className="text-base font-semibold text-emerald-300">{completedCount}</span>
              </div>
              <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-center">
                <span className="block text-[10px] uppercase tracking-wider text-rose-400/80">Failed</span>
                <span className="text-base font-semibold text-rose-300">{failedCount}</span>
              </div>
            </div>

            {/* Execution Step Timeline */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Execution Timeline
                </h2>
                <span className="text-[11px] text-zinc-500">Click to inspect</span>
              </div>

              <div className="space-y-2">
                {timeline.map((step) => {
                  const isSelected = selectedStepId === step.id;
                  return (
                    <button
                      key={step.id}
                      onClick={() => setSelectedStepId(step.id)}
                      data-testid={`timeline-step-${step.id}`}
                      className={`group flex w-full items-center justify-between rounded-xl border p-3 text-left transition-all ${
                        isSelected
                          ? "border-blue-500/60 bg-blue-500/10 shadow-[0_0_15px_rgba(59,130,246,0.15)]"
                          : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12] hover:bg-white/[0.04]"
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-2">
                          <p className={`truncate text-xs font-medium ${isSelected ? "text-blue-300" : "text-zinc-200"}`}>
                            {step.label}
                          </p>
                          {step.attempts > 0 && (
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] font-mono text-zinc-400">
                              r:{step.attempts}
                            </span>
                          )}
                        </div>
                        <p className="truncate font-mono text-[10px] text-zinc-500 mt-0.5">
                          {step.id}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {getStatusBadge(step.status)}
                        <ChevronRight className={`h-3.5 w-3.5 text-zinc-600 transition-transform ${isSelected ? "translate-x-0.5 text-blue-400" : "group-hover:translate-x-0.5"}`} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-white/[0.06] text-[11px] text-zinc-600">
            Interactive Run Center • UPPR Rev 4.1
          </div>
        </aside>

        {/* Live Canvas Area */}
        <main className="relative flex-1 overflow-hidden">
          <MemoizedLiveViewer
            runId={runId}
            initialNodes={initialNodes}
            initialEdges={initialEdges}
            onNodesUpdate={setLiveNodes}
            onNodeClick={(nodeId) => setSelectedStepId(nodeId)}
          />
        </main>
      </div>

      {/* Step Inspector Drawer (FC-025, FC-026) */}
      <StepInspectorDrawer
        isOpen={Boolean(selectedStepId)}
        onClose={() => setSelectedStepId(null)}
        step={selectedStep}
        canRetry={canOperate && !snapshotTampered}
        isRetrying={isRetrying}
        onRetry={handleRetryStep}
      />

      {/* Operator Cancel Run Modal (FC-026) */}
      {cancelModalOpen && (
        <div
          data-testid="cancel-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#0d0d14] p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
                <Ban className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Cancel Workflow Execution
                </h3>
                <p className="text-xs text-zinc-400">
                  Abort in-flight tasks and rollback completed steps.
                </p>
              </div>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              Are you sure you want to cancel this execution? Active steps will be halted,
              pending steps will be marked CANCELLED, and previously completed steps will undergo
              reverse saga compensation.
            </p>

            {cancelError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                {cancelError}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">
                Cancellation Reason (Audited)
              </label>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for operator cancellation..."
                rows={3}
                className="w-full rounded-xl border border-white/[0.08] bg-[#08080c] p-3 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => {
                  setCancelModalOpen(false);
                  setCancelError(null);
                }}
                disabled={isCancelling}
                className="rounded-xl px-4 py-2 text-xs font-medium text-zinc-400 hover:bg-white/[0.06] hover:text-white transition-all disabled:opacity-50"
              >
                Dismiss
              </button>
              <button
                onClick={handleCancelRun}
                disabled={isCancelling}
                data-testid="confirm-cancel-run-button"
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-rose-600/20 hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                <Ban className={`h-3.5 w-3.5 ${isCancelling ? "animate-spin" : ""}`} />
                <span>{isCancelling ? "Cancelling..." : "Confirm Cancellation"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
