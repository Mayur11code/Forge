// src/lib/notifications/service.ts
/**
 * FC-032: Durable In-App Notification Service & Preference Engine
 *
 * Guarantees:
 * 1. Multi-tenant and recipient boundary: Users can only read or mutate their own notifications within their org.
 * 2. Idempotency: Stable idempotencyKey prevents duplicate notifications on worker retries or concurrent deliveries.
 * 3. Server-enforced preferences: Category preferences (task assignment, workflow success, workflow failure)
 *    are enforced server-side before persisting records.
 * 4. Provider boundary: Resend email delivery remains deferred per FC-006.
 */

import { db } from "@/lib/prisma/db";
import { Prisma } from "@prisma/client";

export type NotificationType =
  | "TASK_ASSIGNED"
  | "WORKFLOW_COMPLETED"
  | "WORKFLOW_FAILED"
  | "WORKFLOW_REQUIRES_INTERVENTION";

export interface CreateNotificationInput {
  orgId: string;
  recipientUserId: string;
  type: NotificationType;
  title: string;
  body: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
  idempotencyKey: string;
  tx?: Prisma.TransactionClient;
}

export interface NotificationPreferenceRecord {
  id: string;
  orgId: string;
  userId: string;
  taskAssigned: boolean;
  workflowSuccess: boolean;
  workflowFailed: boolean;
  emailEnabled: boolean;
}

const DEFAULT_PREFERENCES = {
  taskAssigned: true,
  workflowSuccess: true,
  workflowFailed: true,
  emailEnabled: false, // Deferred per FC-006
};

/**
 * Checks whether the recipient user's preferences permit this notification type.
 */
export async function isNotificationPermitted(
  orgId: string,
  userId: string,
  type: NotificationType,
  client: Prisma.TransactionClient | typeof db = db
): Promise<boolean> {
  const pref = await client.notificationPreference.findUnique({
    where: {
      orgId_userId: {
        orgId,
        userId,
      },
    },
  });

  if (!pref) return true; // Default is true for all in-app categories

  if (type === "TASK_ASSIGNED") return pref.taskAssigned;
  if (type === "WORKFLOW_COMPLETED") return pref.workflowSuccess;
  if (type === "WORKFLOW_FAILED" || type === "WORKFLOW_REQUIRES_INTERVENTION") {
    return pref.workflowFailed;
  }

  return true;
}

/**
 * Atomically records a durable in-app notification if permitted by user preferences.
 * Uses idempotent insert (skipping on idempotencyKey collision).
 */
export async function createNotification(
  input: CreateNotificationInput
): Promise<{ success: boolean; notificationId?: string; suppressedByPreference?: boolean }> {
  const client = input.tx ?? db;

  // 1. Preference check
  const permitted = await isNotificationPermitted(
    input.orgId,
    input.recipientUserId,
    input.type,
    client
  );

  if (!permitted) {
    return { success: true, suppressedByPreference: true };
  }

  // 2. Idempotent creation
  try {
    const notification = await client.notification.upsert({
      where: { idempotencyKey: input.idempotencyKey },
      update: {}, // Idempotent no-op if already generated
      create: {
        orgId: input.orgId,
        recipientUserId: input.recipientUserId,
        type: input.type,
        title: input.title,
        body: input.body,
        actionUrl: input.actionUrl ?? null,
        metadata: (input.metadata as Prisma.InputJsonValue) ?? undefined,
        idempotencyKey: input.idempotencyKey,
      },
    });

    return { success: true, notificationId: notification.id };
  } catch (err) {
    // Unique constraint violation (P2002) is a safe duplicate delivery
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return { success: true };
    }
    throw err;
  }
}

/**
 * Lists notifications for a verified user in an organization.
 */
export async function getNotifications(params: {
  orgId: string;
  userId: string;
  limit?: number;
  unreadOnly?: boolean;
}) {
  const { orgId, userId, limit = 30, unreadOnly = false } = params;
  const boundedLimit = Math.min(100, Math.max(1, limit));

  return db.notification.findMany({
    where: {
      orgId,
      recipientUserId: userId,
      ...(unreadOnly ? { isRead: false } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: boundedLimit,
  });
}

/**
 * Returns the unread notification count for a verified recipient.
 */
export async function getUnreadNotificationCount(params: {
  orgId: string;
  userId: string;
}): Promise<number> {
  const { orgId, userId } = params;
  return db.notification.count({
    where: {
      orgId,
      recipientUserId: userId,
      isRead: false,
    },
  });
}

/**
 * Marks a single notification as read with tenant and ownership verification.
 */
export async function markNotificationRead(params: {
  orgId: string;
  userId: string;
  notificationId: string;
}): Promise<{ success: boolean; count: number }> {
  const { orgId, userId, notificationId } = params;

  const result = await db.notification.updateMany({
    where: {
      id: notificationId,
      orgId,
      recipientUserId: userId,
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });

  return { success: true, count: result.count };
}

/**
 * Marks all notifications as read for a verified recipient in an organization.
 */
export async function markAllNotificationsRead(params: {
  orgId: string;
  userId: string;
}): Promise<{ success: boolean; count: number }> {
  const { orgId, userId } = params;

  const result = await db.notification.updateMany({
    where: {
      orgId,
      recipientUserId: userId,
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });

  return { success: true, count: result.count };
}

/**
 * Retrieves per-user, per-organization delivery preferences.
 */
export async function getNotificationPreferences(params: {
  orgId: string;
  userId: string;
}) {
  const { orgId, userId } = params;

  const pref = await db.notificationPreference.findUnique({
    where: {
      orgId_userId: {
        orgId,
        userId,
      },
    },
  });

  if (!pref) {
    return {
      orgId,
      userId,
      ...DEFAULT_PREFERENCES,
    };
  }

  return {
    orgId: pref.orgId,
    userId: pref.userId,
    taskAssigned: pref.taskAssigned,
    workflowSuccess: pref.workflowSuccess,
    workflowFailed: pref.workflowFailed,
    emailEnabled: false, // Explicitly false per FC-006 deferral
  };
}

/**
 * Updates notification preferences.
 */
export async function updateNotificationPreferences(params: {
  orgId: string;
  userId: string;
  taskAssigned?: boolean;
  workflowSuccess?: boolean;
  workflowFailed?: boolean;
}) {
  const { orgId, userId, taskAssigned, workflowSuccess, workflowFailed } = params;

  return db.notificationPreference.upsert({
    where: {
      orgId_userId: {
        orgId,
        userId,
      },
    },
    update: {
      ...(taskAssigned !== undefined ? { taskAssigned } : {}),
      ...(workflowSuccess !== undefined ? { workflowSuccess } : {}),
      ...(workflowFailed !== undefined ? { workflowFailed } : {}),
      emailEnabled: false, // Invariant: Resend live delivery remains deferred
    },
    create: {
      orgId,
      userId,
      taskAssigned: taskAssigned ?? DEFAULT_PREFERENCES.taskAssigned,
      workflowSuccess: workflowSuccess ?? DEFAULT_PREFERENCES.workflowSuccess,
      workflowFailed: workflowFailed ?? DEFAULT_PREFERENCES.workflowFailed,
      emailEnabled: false,
    },
  });
}
