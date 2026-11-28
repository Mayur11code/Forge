import { generateText, type ModelMessage } from "ai";

import { agentModel } from "./model";
import { resolveOrganizationLanguageModel, AiResolverError } from "@/lib/ai/resolver";
import {
  AGENT_PROMPT_VERSION,
  buildAgentSystemPrompt,
} from "./prompts/system-prompt";
import { retrieveOrganizationContext } from "./services/context-retrieval";
import { agentTools } from "./tools/registry";
import { getAgentSessionForWorker } from "./session-service";
import { decideStepGate, decideToolCalls, decideEmptyTurn } from "./loop-policy";
import { JsonValue } from "./types";
import type { AgentTerminalReason } from "./types";
import { buildModelMessages } from "./message-mapper";
import { getMessages } from "./services/message-service";
import { createMessage } from "./services/message-service";
import { MAX_AGENT_STEPS } from "./constants";

/**
 * Exhaustive outcome of one agent loop turn.
 *
 * Every variant is produced by `runAgentLoop` and must be handled explicitly
 * by the caller. `MAX_STEPS_EXCEEDED` is kept separate from `COMPLETE` because
 * an exhausted run produced no final answer; collapsing the two is what
 * previously produced DB=FAILED with wire=COMPLETED.
 */
export type LoopResult =
  | {
      kind: "COMPLETE";
      response: string;
    }
  | {
      kind: "TOOL_CALL";
      toolName: string;
      toolCallId: string;
      input: JsonValue;
    }
  | {
      kind: "MAX_STEPS_EXCEEDED";
      maxSteps: number;
      currentStep: number;
    }
  | {
      kind: "FAILED";
      reason: AgentTerminalReason;
      message: string;
    };

export async function runAgentLoop(
  sessionId: string,
  modelOverride?: Parameters<typeof generateText>[0]["model"]
): Promise<LoopResult> {
  const session = await getAgentSessionForWorker(sessionId);

  if (!session) {
    return {
      kind: "FAILED",
      reason: "SESSION_NOT_FOUND",
      message: `Agent session '${sessionId}' not found.`,
    };
  }

  // Step budget gate. `session.currentStep` was already incremented by the
  // durable claim, so it is the 1-based index of the turn about to run.
  // No model call is made once the budget is spent.
  const gate = decideStepGate(session.currentStep, MAX_AGENT_STEPS);

  if (gate.kind === "STOP_MAX_STEPS") {
    return {
      kind: "MAX_STEPS_EXCEEDED",
      maxSteps: gate.maxSteps,
      currentStep: gate.currentStep,
    };
  }

  const dbMessages = await getMessages(session.id);

  const messages = buildModelMessages(dbMessages);

  // The session records the contract it was CREATED under; the prompt is
  // rebuilt from current source on every turn. A mismatch means this
  // transcript spans two contracts, which is worth seeing in the logs when a
  // run later misbehaves.
  if (session.promptVersion !== AGENT_PROMPT_VERSION) {
    console.warn(
      `[AGENT] Session ${session.id} was created under prompt ` +
        `${session.promptVersion} but is running ${AGENT_PROMPT_VERSION}.`,
    );
  }

  // Resolve model:
  // 1. Prefer caller override (for direct test injection)
  // 2. Otherwise resolve via centralized organization-aware provider resolver.
  //    This checks whether an active BYOK credential exists, or if platform fallback
  //    is permitted by authoritative tier entitlement policy.
  //    Fails closed if BYOK is required or unconfigured, without bypassing to platform singleton.
  let effectiveModel = modelOverride;
  if (!effectiveModel) {
    const orgId = session.organization?.id || (session as { orgId?: string }).orgId;
    if (!orgId) {
      return {
        kind: "FAILED",
        reason: "ERROR",
        message: "Organization ID is required for AI agent execution.",
      };
    }

    try {
      effectiveModel = await resolveOrganizationLanguageModel({
        orgId,
        fallbackModel: agentModel,
      });
    } catch (err) {
      if (err instanceof AiResolverError) {
        return {
          kind: "FAILED",
          reason: "ERROR",
          message: err.message,
        };
      }
      throw err;
    }
  }

  const lastUserMsg = [...dbMessages].reverse().find((m) => {
    const raw = m.message as Record<string, unknown> | null;
    return raw?.role === "user";
  });
  const userQuery =
    lastUserMsg && typeof (lastUserMsg.message as Record<string, unknown>)?.content === "string"
      ? ((lastUserMsg.message as Record<string, unknown>).content as string)
      : undefined;

  let retrievedContextStr: string | undefined;
  const currentOrgId = session.organization?.id || (session as { orgId?: string }).orgId;
  if (currentOrgId) {
    try {
      const orgContext = await retrieveOrganizationContext({ orgId: currentOrgId, query: userQuery });
      retrievedContextStr = orgContext.formattedContext;
    } catch (ctxErr) {
      console.warn("[AGENT LOOP RUNNER] Context retrieval error:", ctxErr);
    }
  }

  const result = await generateText({
    model: effectiveModel,
    system: buildAgentSystemPrompt({
      organizationName: session.organization?.name ?? "Forge Organization",
      retrievedContext: retrievedContextStr,
    }),
    messages,
    tools: agentTools,
  });

  // Resolve the turn BEFORE persisting anything. Persisting an assistant
  // message with tool calls that will never receive matching tool results
  // would corrupt the transcript.
  const expectsToolCall = result.finishReason === "tool-calls";
  const toolCallDecision = decideToolCalls(
    expectsToolCall ? result.toolCalls : [],
  );

  if (toolCallDecision.kind === "TOO_MANY_CALLS") {
    return {
      kind: "FAILED",
      reason: "MULTIPLE_TOOL_CALLS",
      message:
        `Model returned ${toolCallDecision.count} tool calls in a single turn. ` +
        `This agent allows at most one tool call per model turn.`,
    };
  }

  if (
    toolCallDecision.kind === "EMPTY_TOOL_CLAIMS" ||
    (toolCallDecision.kind === "NO_CALLS" && expectsToolCall)
  ) {
    return {
      kind: "FAILED",
      reason: "NO_TOOL_CALL",
      message: "Model finished with tool-calls but returned no tool call.",
    };
  }

  for (const message of result.response.messages as ModelMessage[]) {
    await createMessage({
      sessionId: session.id,
      step: session.currentStep,
      message,
    });
  }

  if (toolCallDecision.kind === "ONE_CALL") {
    return {
      kind: "TOOL_CALL",
      toolName: toolCallDecision.toolName,
      toolCallId: toolCallDecision.toolCallId,
      input: toolCallDecision.input,
    };
  }

  // A turn that produced neither a tool call nor any text said nothing at all.
  // It is NOT a completion: reporting it as one marks the session COMPLETED
  // with an empty final answer, which is a silent no-op the user cannot
  // distinguish from a finished run. The live capstone hit exactly that.
  //
  // The check sits AFTER the tool-call branch, because a turn that calls a
  // tool says everything it means in the call itself and has no prose at all.
  const emptyTurn = decideEmptyTurn({
    text: result.text,
    toolCallCount: result.toolCalls.length,
    finishReason: result.finishReason,
  });

  if (emptyTurn.kind === "EMPTY") {
    return {
      kind: "FAILED",
      reason: "EMPTY_MODEL_RESPONSE",
      message: emptyTurn.message,
    };
  }

  return {
    kind: "COMPLETE",
    response: result.text,
  };
}
