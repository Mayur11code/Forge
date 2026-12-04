"use server";

import { auth } from "@/lib/auth/auth";
import { db } from "@/lib/prisma/db";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { deleteTaskTransactionally } from "@/lib/deletion/service";
import { revalidatePath } from "next/cache";

export interface DeleteTaskActionResult {
  success: boolean;
  taskId?: string;
  error?: string;
}

export interface DeleteMultipleTasksActionResult {
  success: boolean;
  deletedCount?: number;
  deletedIds?: string[];
  error?: string;
}

/**
 * Server action to delete a single task with strict tenant verification.
 */
export async function deleteTaskAction({
  orgSlug,
  taskId,
}: {
  orgSlug: string;
  taskId: string;
}): Promise<DeleteTaskActionResult> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Unauthorized: Active session required." };
    }

    if (!orgSlug || !taskId) {
      return { success: false, error: "Invalid task deletion parameters." };
    }

    const access = await getOrgAccess(orgSlug);
    if (!access) {
      return { success: false, error: "Unauthorized: Access to organization denied." };
    }

    // 1. Verify task exists and belongs to this organization
    const task = await db.task.findUnique({
      where: { id: taskId },
      select: {
        id: true,
        projectId: true,
        project: {
          select: { orgId: true },
        },
      },
    });

    if (!task) {
      return { success: false, error: "Task not found." };
    }

    if (task.project.orgId !== access.organization.id) {
      return { success: false, error: "Unauthorized: Task does not belong to organization." };
    }

    // 2. Perform transactional deletion
    const delResult = await deleteTaskTransactionally(taskId);
    if (!delResult.success) {
      return { success: false, error: "Failed to delete task transactionally." };
    }

    // 3. Revalidate caches
    revalidatePath(`/org/${orgSlug}/tasks`);
    revalidatePath(`/org/${orgSlug}/projects/${task.projectId}`);

    return { success: true, taskId };
  } catch (error) {
    console.error("[DELETE TASK ACTION]", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Internal Server Error deleting task.",
    };
  }
}

/**
 * Server action to delete multiple tasks with strict tenant verification.
 */
export async function deleteMultipleTasksAction({
  orgSlug,
  taskIds,
}: {
  orgSlug: string;
  taskIds: string[];
}): Promise<DeleteMultipleTasksActionResult> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Unauthorized: Active session required." };
    }

    if (!orgSlug || !Array.isArray(taskIds) || taskIds.length === 0) {
      return { success: false, error: "No tasks specified for deletion." };
    }

    const access = await getOrgAccess(orgSlug);
    if (!access) {
      return { success: false, error: "Unauthorized: Access to organization denied." };
    }

    // Bounded batch size protection (max 50 per call)
    const targetIds = taskIds.slice(0, 50);

    // 1. Verify all tasks belong to this tenant
    const tasks = await db.task.findMany({
      where: {
        id: { in: targetIds },
        project: { orgId: access.organization.id },
      },
      select: { id: true, projectId: true },
    });

    const authorizedIds = tasks.map((t) => t.id);
    const affectedProjectIds = Array.from(new Set(tasks.map((t) => t.projectId)));

    const deletedIds: string[] = [];

    // 2. Delete each authorized task transactionally
    for (const id of authorizedIds) {
      try {
        const res = await deleteTaskTransactionally(id);
        if (res.success) {
          deletedIds.push(id);
        }
      } catch (err) {
        console.warn(`[BULK DELETE TASK] Failed deleting task ${id}:`, err);
      }
    }

    // 3. Revalidate
    revalidatePath(`/org/${orgSlug}/tasks`);
    for (const pid of affectedProjectIds) {
      revalidatePath(`/org/${orgSlug}/projects/${pid}`);
    }

    return {
      success: true,
      deletedCount: deletedIds.length,
      deletedIds,
    };
  } catch (error) {
    console.error("[DELETE MULTIPLE TASKS ACTION]", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Internal Server Error deleting tasks.",
    };
  }
}
