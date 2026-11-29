"use server";

import { auth } from "@/lib/auth/auth";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import {
  listAgentSessionsForUser,
  deleteAgentSessionForUser,
  getAgentSessionForOwner,
} from "@/lib/ai/agent/session-service";
import { startAgentSession, continueAgentSession } from "@/lib/ai/agent/orchestrator";
import { getMessages } from "@/lib/ai/agent/services/message-service";
import { getToolExecutionsForSession } from "@/lib/ai/agent/services/tool-execution-service";
import { findPendingClarification } from "@/lib/ai/agent/services/clarification-service";
import { describeToolProposal } from "@/lib/ai/agent/tools/registry";
import { toPublicError } from "@/lib/security/public-error";
import { AgentToolExecutionStatus } from "@prisma/client";
import type { MissingUserInputField } from "@/lib/ai/agent/tools/shared-output";

export type SessionActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; code?: string };

/**
 * List conversations belonging strictly to the authenticated user and organization.
 */
export async function listSessionsAction(orgSlug: string): Promise<SessionActionResult<Array<{
  id: string;
  status: string;
  currentStep: number;
  createdAt: string;
  updatedAt: string;
  firstMessagePreview: string;
  messageCount: number;
  toolExecutionCount: number;
}>>> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const orgAccess = await getOrgAccess(orgSlug);
    if (!orgAccess) {
      return { success: false, error: "Forbidden", code: "FORBIDDEN" };
    }

    const rows = await listAgentSessionsForUser({
      orgId: orgAccess.organization.id,
      userId: orgAccess.userId,
    });

    const data = rows.map((r) => {
      let preview = "New conversation";
      const firstMsg = r.messages[0]?.message as Record<string, unknown> | null;
      if (firstMsg && typeof firstMsg.content === "string") {
        preview = firstMsg.content.slice(0, 80);
      }
      return {
        id: r.id,
        status: r.status,
        currentStep: r.currentStep,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
        firstMessagePreview: preview,
        messageCount: r._count.messages,
        toolExecutionCount: r._count.toolExecutions,
      };
    });

    return { success: true, data };
  } catch (error) {
    console.error("[LIST_SESSIONS_ACTION]", error);
    return { success: false, error: "Failed to list sessions." };
  }
}

/**
 * Safely delete an inactive conversation. Refuses deletion of active sessions.
 */
export async function deleteSessionAction(
  orgSlug: string,
  sessionId: string
): Promise<SessionActionResult<{ sessionId: string }>> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const orgAccess = await getOrgAccess(orgSlug);
    if (!orgAccess) {
      return { success: false, error: "Forbidden", code: "FORBIDDEN" };
    }

    const result = await deleteAgentSessionForUser({
      sessionId,
      orgId: orgAccess.organization.id,
      userId: orgAccess.userId,
    });

    if (!result.ok) {
      return {
        success: false,
        error: result.error ?? "Failed to delete session.",
        code: result.code,
      };
    }

    return { success: true, data: { sessionId: result.sessionId ?? sessionId } };
  } catch (error) {
    console.error("[DELETE_SESSION_ACTION]", error);
    return { success: false, error: "Failed to delete session." };
  }
}

/**
 * Send a message into a new or existing conversation.
 */
export async function sendMessageAction(
  orgSlug: string,
  sessionId: string | null,
  message: string
): Promise<SessionActionResult<{ sessionId: string; status: string }>> {
  try {
    const trimmed = message.trim();
    if (!trimmed) {
      return { success: false, error: "Message cannot be empty." };
    }
    if (trimmed.length > 5000) {
      return { success: false, error: "Message exceeds maximum 5000 character length." };
    }

    const authSession = await auth();
    if (!authSession?.user?.id) {
      return { success: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const orgAccess = await getOrgAccess(orgSlug);
    if (!orgAccess) {
      return { success: false, error: "Forbidden", code: "FORBIDDEN" };
    }

    const orgId = orgAccess.organization.id;
    const userId = orgAccess.userId;

    if (!sessionId) {
      // Start a fresh durable session
      const created = await startAgentSession({
        orgId,
        userId,
        initialMessage: {
          role: "user",
          content: trimmed,
        },
      });

      // Immediate in-process trigger so the user gets an immediate response without waiting for background QStash
      import("@/app/api/worker/agent-loop/al").then(({ handleAgentLoop }) => {
        handleAgentLoop({
          event: {
            data: {
              orgId,
              sessionId: created.id,
              expectedStep: 0,
            },
          },
        }).catch((err) => {
          console.warn("[SEND_MESSAGE_ACTION] In-process agent loop trigger error:", err);
        });
      });

      return { success: true, data: { sessionId: created.id, status: created.status } };
    }

    // Continue existing conversation
    const continued = await continueAgentSession({
      sessionId,
      orgId,
      userId,
      message: {
        role: "user",
        content: trimmed,
      },
    });

    const stepToRun = continued.currentStep;
    import("@/app/api/worker/agent-loop/al").then(({ handleAgentLoop }) => {
      handleAgentLoop({
        event: {
          data: {
            orgId,
            sessionId: continued.id,
            expectedStep: stepToRun,
          },
        },
      }).catch((err) => {
        console.warn("[SEND_MESSAGE_ACTION] In-process agent loop trigger error:", err);
      });
    });

    return { success: true, data: { sessionId: continued.id, status: continued.status } };
  } catch (error) {
    console.error("[SEND_MESSAGE_ACTION]", error);
    const msg = error instanceof Error ? error.message : "Failed to send message.";
    return { success: false, error: msg };
  }
}

/**
 * Fetch authoritative session transcript and proposal state.
 */
export async function getSessionStateAction(
  orgSlug: string,
  sessionId: string
): Promise<SessionActionResult<{
  sessionId: string;
  status: string;
  currentStep: number;
  finalResponse: string | null;
  error: string | null;
  terminalReason: string | null;
  createdAt: string;
  updatedAt: string;
  messages: Array<{
    id: string;
    step: number;
    role: string;
    content: string;
    toolCallId?: string | null;
    createdAt: string;
  }>;
  clarification: {
    interactionId: string;
    correlationId: string | null;
    toolName: string;
    fields: MissingUserInputField[];
  } | null;
  toolExecutions: Array<{
    id: string;
    toolCallId: string;
    toolName: string;
    input: unknown;
    status: string;
    error: string | null;
    proposalState?: string | null;
    proposal: { summary: string; fields: Array<{ label: string; value: string }> } | null;
  }>;
}>> {
  try {
    const authSession = await auth();
    if (!authSession?.user?.id) {
      return { success: false, error: "Unauthorized", code: "UNAUTHORIZED" };
    }

    const orgAccess = await getOrgAccess(orgSlug);
    if (!orgAccess) {
      return { success: false, error: "Forbidden", code: "FORBIDDEN" };
    }

    const sessionRow = await getAgentSessionForOwner({
      sessionId,
      orgId: orgAccess.organization.id,
      userId: orgAccess.userId,
    });

    if (!sessionRow) {
      return { success: false, error: "Session not found", code: "NOT_FOUND" };
    }

    const [dbMessages, toolExecutions] = await Promise.all([
      getMessages(sessionRow.id),
      getToolExecutionsForSession(sessionRow.id),
    ]);

    const clarification = findPendingClarification(dbMessages);

    const messages = dbMessages.map((m) => {
      const raw = m.message as Record<string, unknown> | null;
      const role = (raw?.role as string) ?? "assistant";
      let content = "";
      if (typeof raw?.content === "string") {
        content = raw.content;
      } else if (Array.isArray(raw?.content)) {
        content = (raw.content as Array<{ text?: string }>)
          .map((p) => p.text ?? "")
          .join("\n");
      }
      return {
        id: m.id,
        step: m.step,
        role,
        content,
        toolCallId: m.toolCallId,
        createdAt: m.createdAt.toISOString(),
      };
    });

    const mappedExecutions = toolExecutions.map((exec) => ({
      id: exec.id,
      toolCallId: exec.toolCallId,
      toolName: exec.toolName,
      input: exec.input,
      status: exec.status,
      error: toPublicError(exec.error),
      proposalState: exec.proposalState,
      proposal:
        exec.status === AgentToolExecutionStatus.PENDING_CONFIRMATION
          ? describeToolProposal(exec.toolName, exec.input)
          : null,
    }));

    return {
      success: true,
      data: {
        sessionId: sessionRow.id,
        status: sessionRow.status,
        currentStep: sessionRow.currentStep,
        finalResponse: sessionRow.finalResponse,
        error: sessionRow.errorMessage,
        terminalReason: sessionRow.terminalReason,
        createdAt: sessionRow.createdAt.toISOString(),
        updatedAt: sessionRow.updatedAt.toISOString(),
        messages,
        clarification: clarification
          ? {
              interactionId: clarification.interactionId,
              correlationId: clarification.correlationId ?? null,
              toolName: clarification.toolName,
              fields: clarification.fields,
            }
          : null,
        toolExecutions: mappedExecutions,
      },
    };
  } catch (error) {
    console.error("[GET_SESSION_STATE_ACTION]", error);
    return { success: false, error: "Failed to retrieve session state." };
  }
}
