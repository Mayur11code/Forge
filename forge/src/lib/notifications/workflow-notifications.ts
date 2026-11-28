// src/lib/notifications/workflow-notifications.ts
/**
 * FC-032: Workflow Terminal Outcome Notification Dispatcher
 *
 * Emits durable in-app notifications for terminal workflow outcomes (COMPLETED, FAILED, REQUIRES_INTERVENTION)
 * to organization ADMIN and MANAGER members, respecting user preferences and idempotency.
 */

import { db } from "@/lib/prisma/db";
import { createNotification, type NotificationType } from "./service";

export async function notifyWorkflowTerminalOutcome(
  runId: string,
  terminalStatus: "COMPLETED" | "FAILED" | "REQUIRES_INTERVENTION" | "ROLLED_BACK" | "CANCELLED"
): Promise<void> {
  // Only notify for actionable terminal states
  if (
    terminalStatus !== "COMPLETED" &&
    terminalStatus !== "FAILED" &&
    terminalStatus !== "REQUIRES_INTERVENTION"
  ) {
    return;
  }

  try {
    const run = await db.workflowRun.findUnique({
      where: { id: runId },
      select: {
        id: true,
        workflow: {
          select: {
            id: true,
            name: true,
            orgId: true,
          },
        },
      },
    });

    if (!run || !run.workflow) return;

    const orgId = run.workflow.orgId;
    const workflowName = run.workflow.name;

    // Recipient Policy: Dispatch to Admin and Manager roles of the owning organization
    const managers = await db.membership.findMany({
      where: {
        orgId,
        role: { in: ["ADMIN", "MANAGER"] },
      },
      select: { userId: true },
    });

    let notifType: NotificationType;
    let title: string;
    let body: string;

    if (terminalStatus === "COMPLETED") {
      notifType = "WORKFLOW_COMPLETED";
      title = "Workflow Run Completed";
      body = `Workflow "${workflowName}" executed successfully.`;
    } else if (terminalStatus === "FAILED") {
      notifType = "WORKFLOW_FAILED";
      title = "Workflow Run Failed";
      body = `Workflow "${workflowName}" encountered an unrecoverable step failure.`;
    } else {
      notifType = "WORKFLOW_REQUIRES_INTERVENTION";
      title = "Workflow Requires Intervention";
      body = `Workflow "${workflowName}" saga compensation failed. Operator intervention required.`;
    }

    const actionUrl = `/org/${orgId}/runs/${runId}`;

    // Deliver to each manager with deterministic idempotencyKey
    for (const member of managers) {
      const idempotencyKey = `workflow:terminal:${runId}:${terminalStatus}:${member.userId}`;
      await createNotification({
        orgId,
        recipientUserId: member.userId,
        type: notifType,
        title,
        body,
        actionUrl,
        metadata: {
          runId,
          workflowId: run.workflow.id,
          workflowName,
          status: terminalStatus,
        },
        idempotencyKey,
      });
    }
  } catch (err) {
    console.error(`[WORKFLOW_NOTIFICATION_ERROR] Failed to dispatch terminal notification for run ${runId}:`, err);
  }
}
