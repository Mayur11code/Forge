"use server";

import { db } from "@/lib/prisma/db";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { verifyWorkflowSnapshotIntegrity } from "@/lib/workflow/validation/canonical-hash";
import { buildWorkflowOutboxDedupeKey, drainWorkflowOutbox } from "@/lib/workflow/execution/outbox";
import { initiateWorkflowRollback } from "@/lib/workflow/execution/evaluator";
import type { WorkflowExecutionSnapshot } from "@/lib/workflow-types/snapshot";

export type RetryResult =
  | { success: true; runId: string; stepId: string }
  | {
      success: false;
      error: string;
      requiresConfirmation?: boolean;
      isIrreversible?: boolean;
    };

export type CancelResult =
  | { success: true; runId: string; status: "CANCELLED" | "ROLLING_BACK"; message: string }
  | { success: false; error: string };

const IRREVERSIBLE_ACTIONS = new Set(["email.send", "http.request"]);

/**
 * Operator action to retry a specific failed step in a workflow run.
 *
 * Requirements (FC-026):
 * 1. Authenticated session & ADMIN or MANAGER role in the run's organization.
 * 2. Immutable execution snapshot integrity verified (never retry against altered definition).
 * 3. Step must be in FAILED status (cannot retry pending, success, or compensating steps).
 * 4. Run must not have unresolved compensation failures (COMPENSATION_FAILED).
 * 5. Irreversible actions require explicit operator confirmation (`confirmIrreversible: true`).
 * 6. Atomically resets StepRun, emits WorkflowOutbox event with new dispatchGeneration, and records ExecutionAuditLog.
 */
export async function retryWorkflowRun(input: {
  runId: string;
  stepId: string;
  orgId: string;
  confirmIrreversible?: boolean;
}): Promise<RetryResult> {
  const { runId, stepId, orgId, confirmIrreversible } = input;

  const access = await getOrgAccess(orgId);
  if (!access) {
    return { success: false, error: "Unauthorized: Active session required." };
  }

  // Server-side role authorization
  if (access.membership.role !== "ADMIN" && access.membership.role !== "MANAGER") {
    return { success: false, error: "FORBIDDEN: Admin or Manager role required to retry workflow executions." };
  }

  // Tenant-scoped fetch
  const run = await db.workflowRun.findFirst({
    where: {
      id: runId,
      workflow: {
        organization: {
          id: access.organization.id,
        },
      },
    },
    include: {
      workflow: true,
      stepRuns: true,
    },
  });

  if (!run) {
    return { success: false, error: "Workflow run not found in this organization." };
  }

  // Verify immutable execution snapshot integrity
  if (run.definitionSnapshot) {
    const verification = verifyWorkflowSnapshotIntegrity(
      run.definitionSnapshot,
      run.definitionHash,
    );
    if (!verification.valid) {
      return {
        success: false,
        error: `Cannot retry: Immutable execution snapshot verification failed (${verification.code}). Execution definition is compromised.`,
      };
    }
  }

  // Check compensation intervention requirement
  const hasCompensationDeadLetter = run.stepRuns.some(
    (sr) => sr.status === "COMPENSATION_FAILED",
  );
  if (hasCompensationDeadLetter || run.status === "REQUIRES_INTERVENTION") {
    return {
      success: false,
      error: "Cannot retry forward step: Run requires saga intervention due to failed compensation (COMPENSATION_FAILED). Automatic forward progression is blocked.",
    };
  }

  // Locate the target StepRun
  const stepRun = run.stepRuns.find((sr) => sr.stepId === stepId);
  if (!stepRun) {
    return { success: false, error: `Step '${stepId}' not found in run ${runId}.` };
  }

  if (stepRun.status !== "FAILED") {
    return {
      success: false,
      error: `Step '${stepId}' is not in FAILED state (current status: ${stepRun.status}). Only failed steps may be retried.`,
    };
  }

  // Inspect action type to enforce irreversible confirmation
  let actionType = "unknown";
  if (run.definitionSnapshot) {
    const snapshot = run.definitionSnapshot as unknown as WorkflowExecutionSnapshot;
    const stepDef = snapshot.definition?.steps?.[stepId];
    if (stepDef) {
      actionType = stepDef.action;
    }
  }

  if (IRREVERSIBLE_ACTIONS.has(actionType) && !confirmIrreversible) {
    return {
      success: false,
      requiresConfirmation: true,
      isIrreversible: true,
      error: `Action '${actionType}' has irreversible external side-effects (e.g. external network or email transmission) that may be duplicated. Please confirm re-execution.`,
    };
  }

  // Prepare atomic retry transition
  const generation = (stepRun.attempts || 0) + 1;
  const dedupeKey = buildWorkflowOutboxDedupeKey({
    runId,
    stepRunId: stepRun.id,
    actionType: "EXECUTE",
    generation,
  });

  try {
    await db.$transaction(async (tx) => {
      // 1. Reset StepRun state for retry
      await tx.stepRun.update({
        where: { id: stepRun.id },
        data: {
          status: "PENDING",
          error: null,
          attempts: { increment: 1 },
          startedAt: null,
          completedAt: null,
        },
      });

      // 2. Transition WorkflowRun back to RUNNING if FAILED
      if (run.status === "FAILED") {
        await tx.workflowRun.update({
          where: { id: run.id },
          data: {
            status: "RUNNING",
            completedAt: null,
            lastAdvancedAt: new Date(),
          },
        });
      }

      // 3. Atomically record WorkflowOutbox intent
      await tx.workflowOutbox.upsert({
        where: { dedupeKey },
        create: {
          orgId: access.organization.id,
          runId,
          stepRunId: stepRun.id,
          stepId,
          eventType: "EXECUTE_WORKFLOW_NODE",
          payload: {
            runId,
            stepRunId: stepRun.id,
            kind: "ACTION",
          },
          dedupeKey,
          status: "PENDING",
          dispatchGeneration: generation,
          nextAttemptAt: new Date(),
        },
        update: {
          status: "PENDING",
          nextAttemptAt: new Date(),
          leaseToken: null,
        },
      });

      // 4. Durable audit log
      await tx.executionAuditLog.create({
        data: {
          runId,
          stepId: stepRun.id,
          logLevel: "WARN",
          eventType: "OPERATOR_RETRY",
          message: `Step '${stepId}' retried by operator ${access.userId} (generation ${generation}).`,
          payload: {
            operatorUserId: access.userId,
            actionType,
            generation,
          },
        },
      });
    });

    // Drain outbox non-blocking to dispatch work immediately
    drainWorkflowOutbox({ throwOnError: false }).catch(() => {});

    return { success: true, runId, stepId };
  } catch (err) {
    console.error(`[OPERATOR] Retry failed for run ${runId} step ${stepId}:`, err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Retry transaction failed.",
    };
  }
}

/**
 * Operator action to cancel an in-flight workflow run.
 *
 * Requirements (FC-026):
 * 1. Authenticated session & ADMIN or MANAGER role in the run's organization.
 * 2. Only active runs (PENDING, RUNNING) can be cancelled.
 * 3. Pending/retrying steps are atomically cancelled (ghost-busting).
 * 4. Completed steps (SUCCESS) trigger reverse saga compensation to undo reversible mutations.
 * 5. Run status transitions to ROLLING_BACK if compensation is required, or CANCELLED immediately.
 * 6. Durable audit log recorded with operator identity.
 */
export async function cancelWorkflowRun(input: {
  runId: string;
  orgId: string;
  reason?: string;
}): Promise<CancelResult> {
  const { runId, orgId, reason } = input;

  const access = await getOrgAccess(orgId);
  if (!access) {
    return { success: false, error: "Unauthorized: Active session required." };
  }

  // Server-side role authorization
  if (access.membership.role !== "ADMIN" && access.membership.role !== "MANAGER") {
    return { success: false, error: "FORBIDDEN: Admin or Manager role required to cancel workflow executions." };
  }

  // Tenant-scoped fetch
  const run = await db.workflowRun.findFirst({
    where: {
      id: runId,
      workflow: {
        organization: {
          id: access.organization.id,
        },
      },
    },
    include: {
      stepRuns: true,
    },
  });

  if (!run) {
    return { success: false, error: "Workflow run not found in this organization." };
  }

  // Verify run is cancellable
  const TERMINAL_STATUSES = ["COMPLETED", "FAILED", "ROLLED_BACK", "CANCELLED"];
  if (TERMINAL_STATUSES.includes(run.status)) {
    return {
      success: false,
      error: `Cannot cancel workflow run: Run is already in terminal state '${run.status}'.`,
    };
  }

  if (run.status === "ROLLING_BACK") {
    return {
      success: false,
      error: "Workflow run is already rolling back.",
    };
  }

  const cancelMetadata = {
    requestedBy: access.userId,
    requestedAt: new Date().toISOString(),
    reason: reason || "Operator manual cancellation",
  };

  const completedSteps = run.stepRuns.filter((sr) => sr.status === "SUCCESS");
  const cancellableStepIds = run.stepRuns
    .filter((sr) => sr.status === "PENDING" || sr.status === "RETRYING")
    .map((sr) => sr.id);

  const finalStatus: "CANCELLED" | "ROLLING_BACK" =
    completedSteps.length > 0 ? "ROLLING_BACK" : "CANCELLED";

  try {
    await db.$transaction(async (tx) => {
      // 1. Cancel unstarted and retrying steps immediately (ghost-buster)
      if (cancellableStepIds.length > 0) {
        await tx.stepRun.updateMany({
          where: { id: { in: cancellableStepIds } },
          data: { status: "CANCELLED" },
        });
      }

      // Merge cancellation metadata into context
      const existingContext = (run.context as Record<string, unknown>) ?? {};
      const updatedContext = {
        ...existingContext,
        cancellation: cancelMetadata,
      };

      const anchorStepId = run.stepRuns?.[0]?.id;

      // 2. If completed steps exist, initiate reverse saga compensation
      if (completedSteps.length > 0) {
        await tx.workflowRun.update({
          where: { id: run.id },
          data: {
            status: "ROLLING_BACK",
            context: updatedContext,
            lastAdvancedAt: new Date(),
          },
        });

        // Audit log
        if (anchorStepId) {
          await tx.executionAuditLog.create({
            data: {
              runId: run.id,
              stepId: anchorStepId,
              logLevel: "WARN",
              eventType: "RUN_CANCELLATION_REQUESTED",
              message: `Cancellation requested by operator ${access.userId}. Reverse saga compensation initiated for ${completedSteps.length} completed steps.`,
              payload: cancelMetadata,
            },
          });
        }
      } else {
        // No forward steps completed: terminate run immediately as CANCELLED
        await tx.workflowRun.update({
          where: { id: run.id },
          data: {
            status: "CANCELLED",
            context: updatedContext,
            completedAt: new Date(),
            lastAdvancedAt: new Date(),
          },
        });

        // Audit log
        if (anchorStepId) {
          await tx.executionAuditLog.create({
            data: {
              runId: run.id,
              stepId: anchorStepId,
              logLevel: "INFO",
              eventType: "RUN_CANCELLED",
              message: `Workflow run cancelled by operator ${access.userId}.`,
              payload: cancelMetadata,
            },
          });
        }
      }
    });

    // If rolling back, evaluate the reverse math to push compensation outbox events
    if (finalStatus === "ROLLING_BACK") {
      initiateWorkflowRollback(run.id).catch((err) => {
        console.warn(`[OPERATOR] Background compensation advancement scheduled:`, err);
      });
      return {
        success: true,
        runId,
        status: "ROLLING_BACK",
        message: "Cancellation initiated. Completed reversible actions are being rolled back.",
      };
    }

    return {
      success: true,
      runId,
      status: "CANCELLED",
      message: "Workflow run cancelled successfully.",
    };
  } catch (err) {
    console.error(`[OPERATOR] Cancellation failed for run ${runId}:`, err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Cancellation transaction failed.",
    };
  }
}
