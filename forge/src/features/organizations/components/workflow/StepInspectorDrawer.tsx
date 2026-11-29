"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Copy,
  Check,
  AlertCircle,
  Zap,
  ShieldAlert,
  Code2,
  RotateCcw,
} from "lucide-react";
import { getStatusBadge, formatDuration } from "../RunsTable";

export type StepRunDetail = {
  id: string;
  stepId: string;
  status: string;
  label?: string;
  actionId?: string;
  kind?: string;
  attempts: number;
  compensationAttempts: number;
  inputs: unknown;
  outputs: unknown;
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
};

interface StepInspectorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  step: StepRunDetail | null;
  canRetry?: boolean;
  isRetrying?: boolean;
  onRetry?: (stepId: string, confirmIrreversible?: boolean) => Promise<void> | void;
}

const SENSITIVE_KEY_PATTERN = /password|secret|token|apikey|authorization|auth|privatekey|cookie/i;

/**
 * Deep defense-in-depth redaction for presentation and clipboard export.
 */
export function redactSecretsDeep(data: unknown, depth = 0): unknown {
  if (depth > 6 || data === undefined || data === null) return data;
  if (typeof data === "string" || typeof data === "number" || typeof data === "boolean") {
    return data;
  }
  if (Array.isArray(data)) {
    return data.map((item) => redactSecretsDeep(item, depth + 1));
  }
  if (typeof data === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(data as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        result[key] = "[REDACTED_SECRET]";
      } else {
        result[key] = redactSecretsDeep(val, depth + 1);
      }
    }
    return result;
  }
  return data;
}

export default function StepInspectorDrawer({
  isOpen,
  onClose,
  step,
  canRetry = false,
  isRetrying = false,
  onRetry,
}: StepInspectorDrawerProps) {
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const [confirmIrreversibleChecked, setConfirmIrreversibleChecked] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  const isIrreversible = step?.actionId === "email.send" || step?.actionId === "http.request";

  const [prevStepId, setPrevStepId] = useState(step?.id);
  if (step?.id !== prevStepId) {
    setPrevStepId(step?.id);
    setConfirmIrreversibleChecked(false);
    setRetryError(null);
  }

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !step) return null;

  const redactedInputs = redactSecretsDeep(step.inputs);
  const redactedOutputs = redactSecretsDeep(step.outputs);

  function handleCopy(text: string, sectionName: string) {
    navigator.clipboard?.writeText(text);
    setCopiedSection(sectionName);
    setTimeout(() => setCopiedSection(null), 2000);
  }

  return (
    <div
      data-testid="step-inspector-drawer"
      className="fixed top-16 bottom-0 right-0 z-50 flex w-full max-w-xl flex-col border-l border-white/[0.08] bg-[#0c0c12]/98 shadow-[0_0_50px_rgba(0,0,0,0.8)] backdrop-blur-2xl transition-transform duration-300"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03]">
            {step.kind === "TRIGGER" ? (
              <Zap className="h-4 w-4 text-amber-400" />
            ) : (
              <Code2 className="h-4 w-4 text-blue-400" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">
                {step.label || step.stepId}
              </h2>
              {getStatusBadge(step.status)}
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-500">
              <span>Node ID: {step.stepId}</span>
              <button
                onClick={() => handleCopy(step.stepId, "stepId")}
                className="hover:text-zinc-300 transition-colors"
                title="Copy Step ID"
              >
                {copiedSection === "stepId" ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>
        </div>

        <button
          onClick={onClose}
          data-testid="close-inspector-button"
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-white transition-colors"
          title="Close (Esc)"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Drawer Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Execution Metadata Card */}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-xs">
          <div>
            <span className="text-zinc-500">Action / Trigger</span>
            <p className="mt-0.5 font-mono text-zinc-300 font-medium truncate">
              {step.actionId || (step.kind === "TRIGGER" ? "workflow.trigger" : "native.action")}
            </p>
          </div>

          <div>
            <span className="text-zinc-500">Duration</span>
            <p className="mt-0.5 font-mono text-zinc-300 font-medium">
              {formatDuration(step.durationMs)}
            </p>
          </div>

          <div>
            <span className="text-zinc-500">Forward Attempts</span>
            <p className="mt-0.5 font-mono text-zinc-300 font-medium">
              {step.attempts}
            </p>
          </div>

          <div>
            <span className="text-zinc-500">Compensation Attempts</span>
            <p className="mt-0.5 font-mono text-zinc-300 font-medium">
              {step.compensationAttempts}
            </p>
          </div>

          <div>
            <span className="text-zinc-500">Started At</span>
            <p className="mt-0.5 text-zinc-300 font-mono text-[11px]">
              {step.startedAt ? new Date(step.startedAt).toLocaleTimeString() : "—"}
            </p>
          </div>

          <div>
            <span className="text-zinc-500">Completed At</span>
            <p className="mt-0.5 text-zinc-300 font-mono text-[11px]">
              {step.completedAt ? new Date(step.completedAt).toLocaleTimeString() : "—"}
            </p>
          </div>
        </div>

        {/* Error Section (if present) */}
        {step.error && (
          <div data-testid="step-error-banner" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 font-semibold text-rose-400">
                <AlertCircle className="h-4 w-4" />
                <span>Execution Error</span>
              </div>
              <button
                onClick={() => handleCopy(step.error ?? "", "error")}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-300 hover:text-white transition-colors"
              >
                {copiedSection === "error" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy Error</span>
                  </>
                )}
              </button>
            </div>
            <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px] text-rose-200 bg-black/40 p-3 rounded-lg border border-rose-500/20 max-h-48 overflow-y-auto">
              {step.error}
            </pre>
          </div>
        )}

        {/* Inputs Payload */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Resolved Step Inputs
            </h3>
            {redactedInputs !== undefined && redactedInputs !== null && (
              <button
                onClick={() =>
                  handleCopy(JSON.stringify(redactedInputs, null, 2), "inputs")
                }
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
              >
                {copiedSection === "inputs" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    <span className="text-emerald-400">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy Inputs</span>
                  </>
                )}
              </button>
            )}
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#08080c] p-3">
            {redactedInputs !== undefined && redactedInputs !== null ? (
              <pre className="max-h-60 overflow-y-auto font-mono text-[11px] text-zinc-300">
                {JSON.stringify(redactedInputs, null, 2)}
              </pre>
            ) : (
              <p className="text-xs text-zinc-600 italic">No input data recorded.</p>
            )}
          </div>
        </div>

        {/* Outputs Payload */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Step Outputs
            </h3>
            {redactedOutputs !== undefined && redactedOutputs !== null && (
              <button
                onClick={() =>
                  handleCopy(JSON.stringify(redactedOutputs, null, 2), "outputs")
                }
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
              >
                {copiedSection === "outputs" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    <span className="text-emerald-400">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy Outputs</span>
                  </>
                )}
              </button>
            )}
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#08080c] p-3">
            {redactedOutputs !== undefined && redactedOutputs !== null ? (
              <pre className="max-h-60 overflow-y-auto font-mono text-[11px] text-zinc-300">
                {JSON.stringify(redactedOutputs, null, 2)}
              </pre>
            ) : (
              <p className="text-xs text-zinc-600 italic">No output data produced.</p>
            )}
          </div>
        </div>
      </div>

      {/* Operator Action Footer (FC-026) */}
      {step.status === "FAILED" && canRetry && onRetry && (
        <div className="border-t border-white/[0.08] bg-[#09090e] p-6 space-y-3">
          {retryError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">
              {retryError}
            </div>
          )}

          {isIrreversible && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-amber-300">
                <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" />
                <span>External Side-Effect Warning</span>
              </div>
              <p className="text-[11px] text-amber-200/80 leading-relaxed">
                This action ({step.actionId}) produces real external side-effects (e.g. emails or HTTP calls).
                Retrying may dispatch duplicate external requests.
              </p>
              <label className="flex items-center gap-2 text-xs font-medium text-amber-100 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={confirmIrreversibleChecked}
                  onChange={(e) => setConfirmIrreversibleChecked(e.target.checked)}
                  className="rounded border-amber-500/40 bg-zinc-900 text-amber-500 focus:ring-amber-500"
                />
                <span>I understand and confirm re-executing this irreversible step</span>
              </label>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs text-zinc-500">
              Operator action (Admin / Manager)
            </span>
            <button
              onClick={async () => {
                try {
                  setRetryError(null);
                  await onRetry(step.stepId, confirmIrreversibleChecked);
                } catch (err: unknown) {
                  setRetryError(err instanceof Error ? err.message : "Failed to retry step");
                }
              }}
              disabled={isRetrying || (isIrreversible && !confirmIrreversibleChecked)}
              data-testid="retry-step-button"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${isRetrying ? "animate-spin" : ""}`} />
              <span>{isRetrying ? "Enqueuing Retry..." : "Retry Failed Step"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
