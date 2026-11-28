// src/app/actions/notifications/index.ts
"use server";

import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import {
  getNotifications,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead,
  getNotificationPreferences,
  updateNotificationPreferences,
} from "@/lib/notifications/service";

/**
 * Ensures authenticated caller belongs to target organization.
 */
async function requireAuthAndAccess(orgId: string) {
  if (!orgId) throw new Error("Missing orgId parameter.");
  const access = await getOrgAccess(orgId);
  if (!access) throw new Error("Unauthorized: Session does not belong to this organization.");
  return access;
}

export async function getNotificationsAction(params: {
  orgId: string;
  limit?: number;
  unreadOnly?: boolean;
}) {
  const access = await requireAuthAndAccess(params.orgId);
  return await getNotifications({
    orgId: access.organization.id,
    userId: access.userId,
    limit: params.limit,
    unreadOnly: params.unreadOnly,
  });
}

export async function getUnreadNotificationCountAction(params: { orgId: string }) {
  const access = await requireAuthAndAccess(params.orgId);
  return await getUnreadNotificationCount({
    orgId: access.organization.id,
    userId: access.userId,
  });
}

export async function markNotificationReadAction(params: {
  orgId: string;
  notificationId: string;
}) {
  if (!params.notificationId) throw new Error("Missing notificationId");
  const access = await requireAuthAndAccess(params.orgId);
  return await markNotificationRead({
    orgId: access.organization.id,
    userId: access.userId,
    notificationId: params.notificationId,
  });
}

export async function markAllNotificationsReadAction(params: { orgId: string }) {
  const access = await requireAuthAndAccess(params.orgId);
  return await markAllNotificationsRead({
    orgId: access.organization.id,
    userId: access.userId,
  });
}

export async function getNotificationPreferencesAction(params: { orgId: string }) {
  const access = await requireAuthAndAccess(params.orgId);
  return await getNotificationPreferences({
    orgId: access.organization.id,
    userId: access.userId,
  });
}

export async function updateNotificationPreferencesAction(params: {
  orgId: string;
  taskAssigned?: boolean;
  workflowSuccess?: boolean;
  workflowFailed?: boolean;
}) {
  const access = await requireAuthAndAccess(params.orgId);
  return await updateNotificationPreferences({
    orgId: access.organization.id,
    userId: access.userId,
    taskAssigned: params.taskAssigned,
    workflowSuccess: params.workflowSuccess,
    workflowFailed: params.workflowFailed,
  });
}
