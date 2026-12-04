"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  X,
  Sparkles,
  Check,
  AlertCircle,
  Loader2,
  HelpCircle,
  CheckCircle2,
  RefreshCw,
  Maximize2,
  Minimize2,
} from "lucide-react";
import type { AppNode, AppEdge } from "@/lib/workflow-types/workflow";
import type { WorkflowProposal } from "@/lib/workflow-types/workflow-proposal";
import type { ProposalReviewModel } from "@/lib/ai/agent/services/proposal-review";
import type { MissingUserInputField } from "@/lib/ai/agent/tools/shared-output";
import type { CriticalityDecisions } from "@/lib/workflow-types/workflow-criticality";
import { projectProposalToUIGraph } from "@/lib/workflow-types/proposal-ui-projection";
import { getPusherClient } from "@/lib/pusher/pusher-client";
import type { AgentStatusEvent } from "@/lib/ai/agent/types";
import { saveWorkflowState } from "@/app/actions/workflows/workflow";

const POLL_INTERVAL_MS = 2000;

export interface WorkflowAgentDrawerProps {
  orgSlug: string;
  workflowId?: string;
  onWorkflowIdChange?: (id: string) => void;
  isOpen: boolean;
  onClose: () => void;
  onPreviewToCanvas: (
    nodes: AppNode[],
    edges: AppEdge[],
    name: string,
    description: string | null
  ) => void;
  onMaterialized?: (workflowId: string) => void;
  onClearCanvas?: () => void;
  currentNodes?: AppNode[];
  currentEdges?: AppEdge[];
  currentName?: string;
  currentDescription?: string | null;
}

type ClarificationView = {
  interactionId: string;
  correlationId: string | null;
  toolName: string;
  step: number | null;
  fields: MissingUserInputField[];
};

type PendingProposalView = {
  interactionId: string;
  toolName: string;
  state: string;
  expiresAt: string | null;
  review: ProposalReviewModel | null;
  proposal: WorkflowProposal | null;
  approvedCriticality: CriticalityDecisions | null;
};

type ProposalOutcomeView = {
  interactionId: string;
  state: string;
  decidedAt: string;
  review: ProposalReviewModel | null;
  proposal: WorkflowProposal | null;
  approvedCriticality: CriticalityDecisions | null;
  workflowId: string | null;
};

type AgentSessionView = {
  sessionId: string;
  status: string;
  currentStep: number;
  finalResponse: string | null;
  error: string | null;
  terminalReason: string | null;
  clarification: ClarificationView | null;
  pendingProposal: PendingProposalView | null;
  proposalOutcome: ProposalOutcomeView | null;
};

function hasChoices(field: MissingUserInputField): boolean {
  return (
    Array.isArray(field.candidateValues) && field.candidateValues.length > 0
  );
}

function formatCanvasContext(
  nodes?: AppNode[],
  edges?: AppEdge[],
  name?: string,
  description?: string | null
): string {
  if (!nodes || nodes.length === 0) return "";

  const lines: string[] = [
    `[EXISTING CANVAS STATE]`,
    `Workflow Name: "${name || "Untitled workflow"}"`,
  ];
  if (description) {
    lines.push(`Workflow Description: "${description}"`);
  }
  lines.push(`Existing Canvas Nodes (${nodes.length}):`);

  nodes.forEach((node, index) => {
    const data = node.data as Record<string, unknown> | undefined;
    const label = data?.label || node.id;
    const actionType = data?.actionType ? `(actionType: ${data.actionType})` : "";
    const eventId = data?.eventId ? `(eventId: ${data.eventId})` : "";
    let configSummary = "";
    if (data?.config && typeof data.config === "object") {
      const keys = Object.keys(data.config as object);
      if (keys.length > 0) {
        configSummary = `, config: ${JSON.stringify(data.config)}`;
      }
    }
    lines.push(
      `- Node ${index + 1} [id: ${node.id}, type: ${node.type}]: "${label}" ${actionType}${eventId}${configSummary}`
    );
  });

  if (edges && edges.length > 0) {
    lines.push(`Existing Connections:`);
    edges.forEach((edge) => {
      lines.push(`- ${edge.source} -> ${edge.target}`);
    });
  }

  lines.push(
    `Note for AI Architect: The user is extending the existing workflow above. Preserve and incorporate the existing steps and connections, and build any requested additional steps or missing branches onto it.`
  );

  return lines.join("\n");
}

export function WorkflowAgentDrawer({
  orgSlug,
  workflowId,
  onWorkflowIdChange,
  isOpen,
  onClose,
  onPreviewToCanvas,
  onMaterialized,
  onClearCanvas,
  currentNodes,
  currentEdges,
  currentName,
  currentDescription,
}: WorkflowAgentDrawerProps) {
  const [prompt, setPrompt] = useState("");
  const [overwriteCanvas, setOverwriteCanvas] = useState(true);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [view, setView] = useState<AgentSessionView | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isSubmittingClarification, setIsSubmittingClarification] = useState(false);
  const [clarificationAnswers, setClarificationAnswers] = useState<Record<string, string>>({});
  const [criticalityDecisions, setCriticalityDecisions] = useState<Record<string, boolean>>({});
  const [isMaterializing, setIsMaterializing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveStatusMessage, setLiveStatusMessage] = useState<string>("Synthesizing workflow topology...");
  const [activeExecutionTool, setActiveExecutionTool] = useState<string | null>(null);
  const [isPusherConnected, setIsPusherConnected] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [runningElapsedSec, setRunningElapsedSec] = useState<number>(0);

  // Track execution time to warn and allow user abort if an upstream call stalls
  useEffect(() => {
    if (!sessionId || view?.status !== "RUNNING" || view.clarification || view.pendingProposal) {
      setRunningElapsedSec(0);
      return;
    }
    const interval = setInterval(() => {
      setRunningElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [sessionId, view?.status, view?.clarification, view?.pendingProposal]);

  // Quick prompt starter chips
  const promptPresets = [
    "User onboarding pipeline: trigger on user.created, create welcome tasks",
    "Incident escalation saga: notify on-call and dispatch pager duty task",
    "E-commerce order fulfillment: invoice generation, inventory sync, and shipping notice",
  ];

  // Reusable session fetcher and proposal projector
  const fetchSessionState = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/agent/session/${id}`, {
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error("Unable to read agent session state.");
      }

      const data = (await res.json()) as AgentSessionView;
      setView(data);
      setError(null);

      // Auto-preview proposal on canvas if proposal exists
      if (data.pendingProposal?.proposal) {
        const prop = data.pendingProposal.proposal;
        const initialDecisions: Record<string, boolean> = {
          ...data.pendingProposal.approvedCriticality,
        };
        for (const key of Object.keys(prop.steps)) {
          if (initialDecisions[key] === undefined) {
            initialDecisions[key] = false;
          }
        }
        setCriticalityDecisions(initialDecisions);

        const projected = projectProposalToUIGraph(prop, initialDecisions);
        if (projected.success) {
          onPreviewToCanvas(
            projected.uiNodes,
            projected.uiEdges,
            prop.name,
            prop.description || null
          );
        }
      }

      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error reading session.");
      return null;
    }
  }, [onPreviewToCanvas]);

  // Restore active agent session from localStorage across page refreshes, ONLY when workflowId exists
  useEffect(() => {
    if (typeof window === "undefined" || !orgSlug) return;

    // Strict rule: DO NOT sync or restore session when opening a new workflow (/workflows/new).
    // A new workflow MUST start completely clean.
    if (!workflowId) {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (
          k &&
          (k.startsWith(`forge_wf_agent_session_${orgSlug}_new`) ||
            k.startsWith(`forge_wf_agent_prompt_${orgSlug}_new`) ||
            k === `forge_wf_agent_session_${orgSlug}` ||
            k === `forge_wf_agent_prompt_${orgSlug}`)
        ) {
          localStorage.removeItem(k);
        }
      }
      setSessionId(null);
      setView(null);
      setPrompt("");
      setError(null);
      setClarificationAnswers({});
      setCriticalityDecisions({});
      return;
    }

    // Only sync if workflowId actually exists
    const storageKey = `forge_wf_agent_session_${orgSlug}_${workflowId}`;
    const promptKey = `forge_wf_agent_prompt_${orgSlug}_${workflowId}`;
    const savedSession = localStorage.getItem(storageKey);
    const savedPrompt = localStorage.getItem(promptKey);

    if (savedPrompt) {
      setPrompt(savedPrompt);
    } else {
      setPrompt("");
    }

    if (savedSession) {
      setSessionId(savedSession);
      void fetchSessionState(savedSession).then((data) => {
        if (!data || data.status === "COMPLETED") {
          localStorage.removeItem(storageKey);
          setSessionId(null);
        }
      });
    } else {
      setSessionId(null);
      setView(null);
    }
  }, [orgSlug, workflowId, fetchSessionState]);

  // Real-time Pusher Subscription with strict tenant isolation
  useEffect(() => {
    if (!sessionId) return;

    const pusher = getPusherClient();
    if (!pusher) return;

    // Strict tenant isolation: private-agent-<sessionId>
    // Authorized via /api/pusher/auth which verifies active user ownership in organization
    const channelName = `private-agent-${sessionId}`;
    const channel = pusher.subscribe(channelName);

    channel.bind("pusher:subscription_succeeded", () => {
      setIsPusherConnected(true);
    });

    channel.bind("pusher:subscription_error", () => {
      setIsPusherConnected(false);
    });

    const handleAgentStatus = (event: AgentStatusEvent) => {
      if (!event || !event.type) return;

      switch (event.type) {
        case "RUNNING":
          setLiveStatusMessage(event.message || "Synthesizing workflow topology...");
          break;
        case "TOOL_PROPOSED":
          setLiveStatusMessage(`Action proposed: ${event.summary || event.toolName}`);
          setActiveExecutionTool(event.toolName);
          break;
        case "TOOL_CONFIRMED":
          setLiveStatusMessage(`Executing confirmed action: ${event.toolName}`);
          break;
        case "TOOL_COMPLETED":
          setLiveStatusMessage(`Completed: ${event.toolName}`);
          setActiveExecutionTool(null);
          break;
        case "CLARIFICATION_REQUESTED":
          setLiveStatusMessage(
            `Clarification required: ${event.fields?.length || 1} parameter(s) needed`
          );
          break;
        case "COMPLETED":
          setLiveStatusMessage("Workflow synthesis complete");
          break;
        case "FAILED":
          setLiveStatusMessage(`Pipeline stopped: ${event.message}`);
          break;
        case "MAX_STEPS_EXCEEDED":
          setLiveStatusMessage(`Step limit reached: ${event.message}`);
          break;
        case "TOOL_EXPIRED":
          setLiveStatusMessage(`Review window expired for ${event.toolName}`);
          break;
        case "TOOL_CANCELLED":
          setLiveStatusMessage(`Action cancelled: ${event.toolName}`);
          break;
      }

      // Immediately synchronize authoritative state from database upon live Pusher event
      void fetchSessionState(sessionId);
    };

    channel.bind("AGENT_STATUS_CHANGE", handleAgentStatus);

    return () => {
      channel.unbind("AGENT_STATUS_CHANGE", handleAgentStatus);
      pusher.unsubscribe(channelName);
      setIsPusherConnected(false);
    };
  }, [sessionId, fetchSessionState]);

  // Durable Fallback Polling Loop
  useEffect(() => {
    if (!sessionId) return;

    let cancelled = false;
    let timer: NodeJS.Timeout | null = null;

    const poll = async () => {
      const data = await fetchSessionState(sessionId);
      if (cancelled) return;

      const isSettled =
        data?.pendingProposal !== null ||
        data?.proposalOutcome !== null ||
        data?.clarification !== null ||
        data?.status !== "RUNNING";

      if (!isSettled) {
        timer = setTimeout(poll, POLL_INTERVAL_MS);
      }
    };

    void poll();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [sessionId, fetchSessionState]);

  // Start Agent Session
  const handleStartWorkflow = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isStarting) return;

    setIsStarting(true);
    setError(null);
    setView(null);

    let activeWfId = workflowId;
    if (!activeWfId) {
      try {
        const createRes = await saveWorkflowState(
          orgSlug,
          currentName || "Untitled workflow",
          currentNodes || [],
          currentEdges || [],
          currentDescription ?? null
        );
        if (createRes.success && createRes.workflowId) {
          activeWfId = createRes.workflowId;
          if (onWorkflowIdChange) {
            onWorkflowIdChange(activeWfId);
          }
        }
      } catch (err) {
        console.warn("[AGENT DRAWER] Could not pre-create draft workflow:", err);
      }
    }

    if (overwriteCanvas && onClearCanvas) {
      onClearCanvas();
    }

    const canvasContext = !overwriteCanvas && currentNodes && currentNodes.length > 0
      ? formatCanvasContext(
          currentNodes,
          currentEdges,
          currentName,
          currentDescription
        )
      : null;

    let message = trimmed;
    if (canvasContext) {
      message = `${canvasContext}\n\n[USER REQUEST]: ${trimmed}`;
      if (message.length > 4900) {
        message = message.slice(0, 4900);
      }
    }

    try {
      const res = await fetch("/api/agent/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgSlug, message }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to initialize workflow agent.");
      }

      const body = (await res.json()) as { sessionId?: string };
      if (!body.sessionId) {
        throw new Error("Agent initialization did not return a session ID.");
      }

      setSessionId(body.sessionId);
      if (typeof window !== "undefined") {
        if (activeWfId) {
          localStorage.setItem(`forge_wf_agent_session_${orgSlug}_${activeWfId}`, body.sessionId);
          localStorage.setItem(`forge_wf_agent_prompt_${orgSlug}_${activeWfId}`, trimmed);
        }
        localStorage.removeItem(`forge_wf_agent_session_${orgSlug}_new`);
        localStorage.removeItem(`forge_wf_agent_prompt_${orgSlug}_new`);
        localStorage.removeItem(`forge_wf_agent_session_${orgSlug}`);
        localStorage.removeItem(`forge_wf_agent_prompt_${orgSlug}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start agent.");
    } finally {
      setIsStarting(false);
    }
  };

  // Submit Clarification Answers
  const handleSubmitClarification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionId || !view?.clarification || isSubmittingClarification) return;

    const { interactionId, correlationId, fields } = view.clarification;
    const answers: Record<string, unknown> = {};

    for (const field of fields) {
      const raw = clarificationAnswers[field.field] ?? "";
      if (hasChoices(field)) {
        const candidates = field.candidateValues as unknown[];
        answers[field.field] = candidates[Number(raw)];
      } else {
        answers[field.field] = raw.trim();
      }
    }

    setIsSubmittingClarification(true);
    setError(null);

    try {
      const res = await fetch(`/api/agent/session/${sessionId}/clarification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interactionId, correlationId, answers }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to submit clarification answers.");
      }

      // Re-read session
      const updated = await fetch(`/api/agent/session/${sessionId}`).then((r) =>
        r.json()
      );
      setView(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setIsSubmittingClarification(false);
    }
  };

  // Toggle Criticality for a step
  const handleToggleCriticality = (stepRef: string) => {
    setCriticalityDecisions((prev) => {
      const next = { ...prev, [stepRef]: !prev[stepRef] };
      // Re-project on canvas
      if (view?.pendingProposal?.proposal) {
        const projected = projectProposalToUIGraph(
          view.pendingProposal.proposal,
          next
        );
        if (projected.success) {
          onPreviewToCanvas(
            projected.uiNodes,
            projected.uiEdges,
            view.pendingProposal.proposal.name,
            view.pendingProposal.proposal.description || null
          );
        }
      }
      return next;
    });
  };

  // Approve & Materialize Workflow into Database
  const handleApproveAndMaterialize = async () => {
    if (!sessionId || !view?.pendingProposal || isMaterializing) return;

    setIsMaterializing(true);
    setError(null);

    try {
      // 1. Submit criticality decisions if modified
      if (Object.keys(criticalityDecisions).length > 0) {
        await fetch(`/api/agent/session/${sessionId}/criticality`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            interactionId: view.pendingProposal.interactionId,
            decisions: criticalityDecisions,
          }),
        }).catch(() => {});
      }

      // 2. Approve proposal
      const approveRes = await fetch(
        `/api/agent/session/${sessionId}/proposal-approval`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            interactionId: view.pendingProposal.interactionId,
          }),
        }
      );

      if (!approveRes.ok) {
        const body = await approveRes.json().catch(() => ({}));
        throw new Error(body.error || "Failed to approve proposal.");
      }

      // 2. Materialize workflow
      const matRes = await fetch(
        `/api/agent/session/${sessionId}/proposal-materialize`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            interactionId: view.pendingProposal.interactionId,
          }),
        }
      );

      if (!matRes.ok) {
        const body = await matRes.json().catch(() => ({}));
        throw new Error(body.error || "Failed to materialize workflow.");
      }

      const matData = (await matRes.json()) as { workflowId?: string };
      if (matData.workflowId) {
        if (typeof window !== "undefined") {
          const key = workflowId || "new";
          localStorage.removeItem(`forge_wf_agent_session_${orgSlug}_${key}`);
          localStorage.removeItem(`forge_wf_agent_prompt_${orgSlug}_${key}`);
          localStorage.removeItem(`forge_wf_agent_session_${orgSlug}`);
          localStorage.removeItem(`forge_wf_agent_prompt_${orgSlug}`);
        }
        if (onMaterialized) {
          onMaterialized(matData.workflowId);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Materialization failed.");
    } finally {
      setIsMaterializing(false);
    }
  };

  const handleStartOver = () => {
    if (typeof window !== "undefined") {
      const key = workflowId || "new";
      localStorage.removeItem(`forge_wf_agent_session_${orgSlug}_${key}`);
      localStorage.removeItem(`forge_wf_agent_prompt_${orgSlug}_${key}`);
      localStorage.removeItem(`forge_wf_agent_session_${orgSlug}`);
      localStorage.removeItem(`forge_wf_agent_prompt_${orgSlug}`);
    }
    setSessionId(null);
    setView(null);
    setError(null);
    setPrompt("");
    setClarificationAnswers({});
    setCriticalityDecisions({});
    if (onClearCanvas) {
      onClearCanvas();
    }
  };

  const handleEditPrompt = () => {
    if (typeof window !== "undefined") {
      const key = workflowId || "new";
      localStorage.removeItem(`forge_wf_agent_session_${orgSlug}_${key}`);
      localStorage.removeItem(`forge_wf_agent_session_${orgSlug}`);
    }
    setSessionId(null);
    setView(null);
    setError(null);
  };

  if (!isOpen) return null;

  return (
    <div
      className={`absolute top-4 right-4 z-30 transition-all duration-300 flex flex-col rounded-none border border-white/[0.12] bg-[#09090d]/98 backdrop-blur-2xl shadow-[0_24px_60px_rgba(0,0,0,0.95)] ${
        isMinimized
          ? "w-72 p-3"
          : "w-96 sm:w-[420px] max-h-[calc(100vh-100px)] overflow-hidden"
      }`}
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] shrink-0 bg-white/[0.01]">
        <div className="flex items-center gap-2.5">
          <span className="px-2 py-0.5 bg-white text-zinc-950 font-mono text-[9px] font-bold tracking-wider rounded-none">
            F // AI
          </span>
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-zinc-100 font-mono">
              Workflow Architect
            </span>
            <span className="text-[10px] text-zinc-500 font-mono">
              Autonomous DAG synthesis
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsMinimized((v) => !v)}
            className="p-1 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition-colors rounded-none"
            title={isMinimized ? "Expand" : "Minimize"}
          >
            {isMinimized ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition-colors rounded-none"
            title="Close Assistant"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {!isMinimized && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
          {error && (
            <div className="p-3 border border-rose-500/30 bg-rose-500/[0.05] text-rose-300 text-xs font-mono flex items-start gap-2 rounded-none">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Prompt Input State */}
          {!sessionId && (
            <div className="space-y-3">
              {/* Active Canvas Context Banner & Overwrite Toggle */}
              {currentNodes && currentNodes.length > 0 && (
                <div className="space-y-2">
                  <div className="p-2.5 rounded-none border border-orange-500/25 bg-orange-500/[0.05] text-xs font-mono text-zinc-300 space-y-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse" />
                        <span className="text-orange-400 font-semibold text-[11px] tracking-wide">
                          Canvas Has {currentNodes.length} Node{currentNodes.length === 1 ? "" : "s"}
                        </span>
                      </div>
                      {onClearCanvas && (
                        <button
                          type="button"
                          onClick={() => onClearCanvas()}
                          className="text-[10px] font-mono text-rose-400 hover:text-rose-300 transition-colors uppercase tracking-wider"
                        >
                          Clear Canvas
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] font-sans text-zinc-400 leading-normal">
                      {overwriteCanvas
                        ? "New workflow will replace current canvas configuration."
                        : "The agent will incorporate existing nodes and build additional branches."}
                    </p>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer select-none px-1">
                    <input
                      type="checkbox"
                      checked={overwriteCanvas}
                      onChange={(e) => setOverwriteCanvas(e.target.checked)}
                      className="h-3.5 w-3.5 rounded-none border-white/20 bg-black/60 text-orange-500 focus:ring-0 cursor-pointer"
                    />
                    <span className="text-xs font-mono text-zinc-300">
                      Overwrite current canvas configuration
                    </span>
                  </label>
                </div>
              )}

              {/* Refined non-pixelated typography */}
              <p className="text-xs font-sans text-zinc-300 font-normal leading-relaxed antialiased tracking-normal">
                Describe the workflow you want to construct. The agent will formulate a DAG topology, clarify missing requirements, and preview it directly on this canvas.
              </p>

              <form onSubmit={handleStartWorkflow} className="space-y-3">
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g. When a new customer sign-up occurs, trigger onboarding tasks, verify billing tier, and dispatch notifications..."
                  rows={4}
                  className="w-full resize-none rounded-none border border-white/[0.1] bg-black/60 p-3.5 text-xs font-sans text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-white/40 focus:ring-0 transition-all shadow-inner"
                />

                <div className="space-y-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-600">
                    Prompt Presets
                  </span>
                  <div className="flex flex-col gap-1.5">
                    {promptPresets.map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPrompt(preset)}
                        className="text-left p-2.5 rounded-none border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.05] hover:border-white/20 text-xs font-sans text-zinc-300 hover:text-white transition-all truncate"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!prompt.trim() || isStarting}
                  className="w-full mt-2 flex items-center justify-center gap-2 py-2.5 rounded-none bg-white hover:bg-zinc-200 text-zinc-950 font-sans text-xs font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-[0_0_20px_rgba(255,255,255,0.15)]"
                >
                  {isStarting ? (
                    <>
                      <Loader2 size={13} className="animate-spin text-zinc-950" />
                      <span>Synthesizing Workflow...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={13} className="text-zinc-950" />
                      <span>Synthesize Workflow</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* 2. Live Agent Reasoning Stage */}
          {sessionId && view?.status === "RUNNING" && !view.clarification && !view.pendingProposal && (
            <div className="p-4 rounded-none border border-orange-500/20 bg-orange-500/[0.02] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-orange-500" />
                  </span>
                  <span className="text-xs font-mono font-semibold text-orange-200">
                    {liveStatusMessage}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 bg-white/[0.02] p-2 border border-white/[0.04]">
                <span>Pipeline Step: #{view?.currentStep ?? 1}</span>
                {activeExecutionTool ? (
                  <span className="text-zinc-300">Tool: {activeExecutionTool}</span>
                ) : (
                  <span>Elapsed: {runningElapsedSec}s</span>
                )}
              </div>

              {runningElapsedSec > 25 && (
                <div className="p-2.5 rounded-none border border-amber-500/30 bg-amber-500/[0.05] text-[11px] font-sans text-amber-200 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-mono text-[10px] text-amber-400">
                    <AlertCircle size={12} />
                    <span>Taking longer than expected ({runningElapsedSec}s)</span>
                  </div>
                  <p className="text-zinc-400 leading-normal">
                    Upstream AI demand is elevated or self-healing is re-driving. You can wait or cancel to adjust your prompt.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleEditPrompt}
                      className="px-2 py-1 bg-white/[0.08] hover:bg-white/[0.15] text-zinc-200 text-[10px] font-mono transition-colors"
                    >
                      Abort & Edit Prompt
                    </button>
                    <button
                      type="button"
                      onClick={handleStartOver}
                      className="px-2 py-1 text-zinc-500 hover:text-zinc-300 text-[10px] font-mono transition-colors"
                    >
                      Cancel Run
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <p className="text-[11px] font-sans text-zinc-400 leading-relaxed font-light">
                  Autonomous agent loop executing live with tenant-isolated security.
                </p>
                <button
                  type="button"
                  onClick={handleEditPrompt}
                  className="shrink-0 text-[10px] font-mono text-zinc-500 hover:text-zinc-300 transition-colors uppercase tracking-wider ml-2"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* 2.2 Loading Session Synchronizer */}
          {sessionId && !view && !error && (
            <div className="p-6 rounded-none border border-white/[0.08] bg-white/[0.02] flex flex-col items-center justify-center space-y-3">
              <Loader2 size={20} className="animate-spin text-zinc-400" />
              <div className="flex flex-col items-center space-y-1">
                <span className="text-xs font-mono font-semibold text-zinc-200">
                  Synchronizing Session
                </span>
                <span className="text-[10px] font-mono text-zinc-500">
                  Retrieving agent DAG pipeline state...
                </span>
              </div>
            </div>
          )}

          {/* 2.5 Failed / Stopped State with Actionable Recovery */}
          {sessionId && (view?.status === "FAILED" || view?.terminalReason || (view && view.status !== "RUNNING" && !view.clarification && !view.pendingProposal)) && (
            <div className="p-4 rounded-none border border-rose-500/30 bg-rose-500/[0.04] space-y-3">
              <div className="flex items-center justify-between border-b border-rose-500/20 pb-2">
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} className="text-rose-400 shrink-0" />
                  <span className="text-xs font-mono font-semibold text-rose-300">
                    Workflow Synthesis Stopped
                  </span>
                </div>
                <span className="text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  {view?.terminalReason || view?.status || "STOPPED"}
                </span>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-sans text-zinc-300 leading-relaxed font-light">
                  {view?.error || view?.finalResponse || error || "The agent encountered an upstream model capacity spike or execution interruption."}
                </p>
                {view?.currentStep !== undefined && (
                  <span className="text-[10px] font-mono text-zinc-500 block">
                    Stopped at pipeline turn #{view.currentStep}
                  </span>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => handleStartWorkflow()}
                  disabled={isStarting}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-none bg-white hover:bg-zinc-200 text-zinc-950 font-sans text-xs font-semibold transition-all shadow-sm disabled:opacity-50"
                >
                  <RefreshCw size={13} className={isStarting ? "animate-spin text-zinc-950" : "text-zinc-950"} />
                  <span>Retry Synthesis</span>
                </button>

                <button
                  type="button"
                  onClick={handleEditPrompt}
                  className="w-full py-2 rounded-none border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.08] text-zinc-300 font-sans text-xs transition-all text-center"
                >
                  Adjust Prompt & Try Again
                </button>

                <button
                  type="button"
                  onClick={handleStartOver}
                  className="w-full py-1 text-center font-mono text-[10px] text-zinc-500 hover:text-zinc-300 transition-colors uppercase tracking-wider"
                >
                  Clear & Start Fresh
                </button>
              </div>
            </div>
          )}

          {/* 3. Clarification Form (AI Questions) */}
          {sessionId && view?.clarification && (
            <form onSubmit={handleSubmitClarification} className="space-y-3">
              <div className="flex items-center gap-2 text-amber-300 font-mono text-xs font-semibold">
                <HelpCircle size={14} />
                <span>Clarification Required</span>
              </div>
              <p className="text-xs font-sans text-zinc-300 leading-relaxed">
                The agent needs additional parameter specifications before generating the workflow proposal.
              </p>

              <div className="space-y-3 pt-1">
                {view.clarification.fields.map((field) => {
                  const choices = hasChoices(field);
                  const val = clarificationAnswers[field.field] ?? "";
                  return (
                    <div
                      key={field.field}
                      className="p-3 rounded-none border border-white/[0.08] bg-white/[0.02] space-y-2"
                    >
                      <label className="text-xs font-sans font-medium text-zinc-200 block">
                        {field.question}
                      </label>
                      <p className="text-[10px] font-mono text-zinc-500">
                        {field.reason}
                      </p>

                      {choices ? (
                        <select
                          value={val}
                          onChange={(e) =>
                            setClarificationAnswers((prev) => ({
                              ...prev,
                              [field.field]: e.target.value,
                            }))
                          }
                          className="w-full rounded-none border border-white/[0.1] bg-[#121218] p-2 text-xs font-sans text-zinc-200 focus:outline-none focus:border-white/30"
                        >
                          <option value="">Select an option...</option>
                          {field.candidateValues?.map((cand, cIdx) => (
                            <option key={cIdx} value={String(cIdx)}>
                              {typeof cand === "object" && cand !== null
                                ? ((cand as Record<string, unknown>).name as string) ||
                                  ((cand as Record<string, unknown>).title as string) ||
                                  JSON.stringify(cand)
                                : String(cand)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={val}
                          onChange={(e) =>
                            setClarificationAnswers((prev) => ({
                              ...prev,
                              [field.field]: e.target.value,
                            }))
                          }
                          placeholder="Specify parameter value..."
                          className="w-full rounded-none border border-white/[0.1] bg-[#121218] p-2 text-xs font-sans text-zinc-200 focus:outline-none focus:border-white/30"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={isSubmittingClarification}
                className="w-full py-2.5 rounded-none bg-white hover:bg-zinc-200 text-zinc-950 font-sans text-xs font-semibold transition-all disabled:opacity-40 shadow-sm"
              >
                {isSubmittingClarification ? "Submitting Answers..." : "Submit Clarification"}
              </button>
            </form>
          )}

          {/* 4. Proposal Generated & Live Preview */}
          {sessionId && view?.pendingProposal?.proposal && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-orange-400" />
                  <span className="text-xs font-mono font-bold text-zinc-100">
                    Proposal Ready
                  </span>
                </div>
                <span className="text-[10px] font-mono text-zinc-500 uppercase">
                  {Object.keys(view.pendingProposal.proposal.steps).length} Steps
                </span>
              </div>

              <div className="space-y-1">
                <h4 className="text-sm font-sans font-semibold text-zinc-100">
                  {view.pendingProposal.proposal.name}
                </h4>
                {view.pendingProposal.proposal.description && (
                  <p className="text-xs font-sans text-zinc-300 leading-relaxed font-light">
                    {view.pendingProposal.proposal.description}
                  </p>
                )}
              </div>

              {/* Step Criticality Breakdown */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">
                    Step Topology & Criticality
                  </span>
                  <span className="text-[9px] font-mono text-zinc-600">
                    CLICK TO TOGGLE SAGA
                  </span>
                </div>

                <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar">
                  {Object.entries(view.pendingProposal.proposal.steps).map(
                    ([stepRef, step]) => {
                      const isCritical = criticalityDecisions[stepRef] === true;
                      return (
                        <div
                          key={stepRef}
                          onClick={() => handleToggleCriticality(stepRef)}
                          className={`p-2.5 rounded-none border cursor-pointer transition-all flex items-center justify-between text-xs font-sans ${
                            isCritical
                              ? "border-rose-500/30 bg-rose-500/[0.05] text-rose-200"
                              : "border-white/[0.08] bg-white/[0.02] text-zinc-300 hover:border-white/20"
                          }`}
                        >
                          <div className="flex flex-col min-w-0 pr-2">
                            <span className="font-semibold truncate">{stepRef}</span>
                            <span className="text-[10px] text-zinc-500 truncate font-mono">
                              Action: {step.action}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-none text-[9px] font-bold uppercase tracking-wider shrink-0 ${
                              isCritical
                                ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                                : "bg-white/[0.04] text-zinc-500 border border-white/[0.06]"
                            }`}
                          >
                            {isCritical ? "Critical" : "Standard"}
                          </span>
                        </div>
                      );
                    }
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="space-y-2 pt-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={handleApproveAndMaterialize}
                  disabled={isMaterializing}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-none bg-white hover:bg-zinc-200 text-zinc-950 font-sans text-xs font-semibold transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)] disabled:opacity-50"
                >
                  {isMaterializing ? (
                    <>
                      <Loader2 size={13} className="animate-spin text-zinc-950" />
                      <span>Materializing Workflow...</span>
                    </>
                  ) : (
                    <>
                      <Check size={14} className="text-zinc-950" />
                      <span>Approve & Materialize Workflow</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2 rounded-none border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.08] text-zinc-300 font-sans text-xs transition-all"
                >
                  Edit Canvas Directly
                </button>

                <button
                  type="button"
                  onClick={handleStartOver}
                  className="w-full py-1 text-center font-mono text-[10px] text-zinc-500 hover:text-zinc-300 transition-colors uppercase tracking-wider"
                >
                  Start Over with New Prompt
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
