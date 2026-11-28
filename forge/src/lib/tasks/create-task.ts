// src/lib/tasks/create-task.ts
//
// CANONICAL task creation business operation.
//
// Every caller (UI server action, workflow action, agent tool executor) must
// funnel through this function. There is exactly one `prisma.task.create`
// for task creation in the codebase, and it lives here.
//
// Security contract:
// - `orgId` / `userId` are TRUSTED and must be supplied by the caller from a
//   server-side source of truth (NextAuth session, persisted Workflow row, or
//   persisted AgentSession row). They are NEVER read from LLM input or from a
//   queue payload.
// - The `projectId` is UNTRUSTED. It is always verified to belong to the
//   trusted org before the write happens.
//
// Worker safety:
// - No `auth()`, no `notFound()`, no `revalidatePath()`, no `next/*` imports.
// - Uses the EXTENDED Prisma client so the `TASK_CREATED` CDC fires exactly
//   as it does for the UI path.

import { prisma } from "@/lib/prisma/extended";
import { db } from "@/lib/prisma/db";
import { recordVectorSyncIntent } from "@/lib/vector/outbox";
import { computeTaskContentHash } from "@/lib/vector/provenance";
import { createTaskSchema } from "@/core/domain";
import { VectorEntityType, type Task } from "@prisma/client";
import {
  recordDomainEventIntent,
  enqueueDomainOutboxWakeup,
  type MutationOrigin,
} from "@/lib/events/domain-outbox";

/**
 * Trusted actor identity. Supplied by the caller, never by the model.
 *
 * `orgId` is REQUIRED and is the authorization boundary.
 * `userId` is optional because a WorkflowRun has no interactive user.
 * `origin` identifies trusted execution provenance (e.g. USER, WORKFLOW, SYSTEM).
 */
export type CreateTaskActor = {
  orgId: string;
  userId?: string;
  origin?: MutationOrigin;
};

export type CreateTaskFailureCode =
  | "INVALID_INPUT"
  | "PROJECT_NOT_FOUND"
  | "ASSIGNEE_NOT_FOUND"
  | "CREATE_FAILED";

/**
 * The full created Task row (scalars only, no relations). The UI server action
 * hands this straight back to `TaskBox`, so it must stay the complete shape.
 * The agent executor projects this down to a compact JSON summary.
 */
export type CreatedTask = Task;

export type CreateTaskResult =
  | { success: true; task: CreatedTask }
  | { success: false; error: string; code: CreateTaskFailureCode };

/**
 * Create a task inside a trusted organization.
 *
 * This is the single business operation for task creation. It:
 *  1. validates the untrusted payload with the shared `createTaskSchema`
 *  2. asserts the project belongs to the trusted org
 *  3. asserts the assignee (when present) is a member of the trusted org
 *  4. writes through the extended Prisma client so CDC events fire
 *
 * It never throws for expected failures; it returns a discriminated result so
 * every caller (including the agent executor) can decide how to surface it.
 */
export async function createTaskInOrg(
  input: unknown,
  actor: CreateTaskActor,
): Promise<CreateTaskResult> {
  // 1. Zod barrier. `createTaskSchema` is the shared contract used by the UI.
  const parsed = createTaskSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      code: "INVALID_INPUT",
      error: "Invalid task input.",
    };
  }

  const data = parsed.data;

  // 2. Project ownership boundary.
  //    `projectId` came from an untrusted source (form, workflow node config,
  //    or LLM output). The org is trusted, so we assert the project is inside
  //    it. A cross-org projectId resolves to null here and never reaches the
  //    write.
  const project = await prisma.project.findFirst({
    where: {
      id: data.projectId,
      orgId: actor.orgId,
    },
    select: { id: true, name: true },
  });

  if (!project) {
    return {
      success: false,
      code: "PROJECT_NOT_FOUND",
      error: "Project not found in this organization.",
    };
  }

  // 3. Assignee membership boundary.
  //    An untrusted `assigneeId` must not be able to attach a task to a user
  //    who does not belong to the organization.
  if (data.assigneeId) {
    const membership = await prisma.membership.findFirst({
      where: {
        userId: data.assigneeId,
        orgId: actor.orgId,
      },
      select: { userId: true },
    });

    if (!membership) {
      return {
        success: false,
        code: "ASSIGNEE_NOT_FOUND",
        error: "Assignee is not a member of this organization.",
      };
    }
  }

  // 4. The single canonical write.
  //    Atomically persists the Task, records VectorOutboxEvent, and records DomainEventOutbox intent in a single transaction.
  try {
    const task = await prisma.$transaction(async (tx) => {
      const created = await tx.task.create({
        data: {
          title: data.title,
          projectId: project.id,
          description: data.description ?? null,
          priority: data.priority,
          assigneeId: data.assigneeId ?? null,
          originType: actor.origin?.originType ?? "USER",
          originWorkflowId: actor.origin?.workflowId ?? null,
          originWorkflowVersionId: actor.origin?.workflowVersionId ?? null,
          originWorkflowRunId: actor.origin?.workflowRunId ?? null,
        },
      });

      const contentHash = computeTaskContentHash({
        id: created.id,
        projectId: created.projectId,
        title: created.title,
        description: created.description,
        status: created.status,
        priority: created.priority,
        assigneeId: created.assigneeId,
      });

      await recordVectorSyncIntent({
        tx,
        orgId: actor.orgId,
        entityType: VectorEntityType.TASK,
        entityId: created.id,
        contentHash,
      });

      await recordDomainEventIntent({
        tx,
        orgId: actor.orgId,
        eventType: "task.created",
        entityType: "TASK",
        entityId: created.id,
        payload: {
          taskId: created.id,
          projectId: created.projectId,
          title: created.title,
          description: created.description,
          priority: created.priority,
          status: created.status,
          assigneeId: created.assigneeId,
        },
        origin: actor.origin,
      });

      // M8 FC-032: In-app notification for initial assignment
      if (created.assigneeId && (!actor.userId || actor.userId !== created.assigneeId)) {
        const { createNotification } = await import("@/lib/notifications/service");
        await createNotification({
          orgId: actor.orgId,
          recipientUserId: created.assigneeId,
          type: "TASK_ASSIGNED",
          title: "New Task Assigned",
          body: `You have been assigned to task "${created.title}".`,
          actionUrl: `/org/${actor.orgId}/projects/${project.id}/tasks/${created.id}`,
          idempotencyKey: `task:assign:${created.id}:${created.assigneeId}`,
          tx,
        });
      }

      return created;
    });

    // 5. Post-commit wake-up for domain event outbox sweeper (non-blocking)
    if (actor.origin?.originType !== "WORKFLOW") {
      enqueueDomainOutboxWakeup().catch((err) => {
        console.warn("[OUTBOX] Fast-path wake-up notification deferred to background sweeper:", err);
      });
    }

    // 6. Asynchronous notification CDC event fired outside the transaction (P14)
    try {
      const { dispatchEvent } = await import("@/lib/events/event-bus");
      await dispatchEvent("TASK_CREATED", {
        taskId: task.id,
        orgId: actor.orgId,
        projectId: task.projectId,
        userId: actor.userId ?? "system-cdc",
        subject: "New Task Created",
        body: `A new task "${task.title}" has been added.`,
      });
    } catch (cdcErr) {
      console.warn("[CDC] Best-effort TASK_CREATED event dispatch failed:", cdcErr);
    }

    return { success: true, task };
  } catch (error) {
    console.error("[createTaskInOrg] Transaction failed:", error);
    return {
      success: false,
      code: "CREATE_FAILED",
      error:
        error instanceof Error
          ? error.message
          : "Task could not be created.",
    };
  }
}
