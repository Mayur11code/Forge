// src/tests/tasks/task-deletion.test.ts
//
// Tenant scope and behavior of task deletion actions:
// - deleteTaskAction
// - deleteMultipleTasksAction

jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/features/organizations/getOrgAccess", () => ({
  getOrgAccess: jest.fn(),
}));

jest.mock("@/lib/deletion/service", () => ({
  deleteTaskTransactionally: jest.fn(),
}));

jest.mock("@/lib/prisma/db", () => ({
  db: {
    task: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
  },
}));

jest.mock("next/cache", () => ({
  revalidatePath: jest.fn(),
}));

import { auth } from "@/lib/auth/auth";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { deleteTaskTransactionally } from "@/lib/deletion/service";
import { db } from "@/lib/prisma/db";
import { revalidatePath } from "next/cache";
import {
  deleteTaskAction,
  deleteMultipleTasksAction,
} from "@/app/actions/Tasks/deleteTask";

const ORG_SLUG = "org-test";
const ORG_ID = "org_123";

describe("Task Deletion Actions", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    (auth as jest.Mock).mockResolvedValue({
      user: { id: "user_123" },
    });

    (getOrgAccess as jest.Mock).mockResolvedValue({
      user: { id: "user_123" },
      membership: { role: "ADMIN" },
      organization: { id: ORG_ID, slug: ORG_SLUG },
    });

    (deleteTaskTransactionally as jest.Mock).mockResolvedValue({
      success: true,
      taskId: "task_1",
    });
  });

  describe("deleteTaskAction", () => {
    it("rejects unauthenticated requests", async () => {
      (auth as jest.Mock).mockResolvedValueOnce(null);

      const res = await deleteTaskAction({ orgSlug: ORG_SLUG, taskId: "task_1" });
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Unauthorized/);
      expect(deleteTaskTransactionally).not.toHaveBeenCalled();
    });

    it("rejects requests if access to organization is denied", async () => {
      (getOrgAccess as jest.Mock).mockResolvedValueOnce(null);

      const res = await deleteTaskAction({ orgSlug: ORG_SLUG, taskId: "task_1" });
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Unauthorized: Access to organization denied/);
      expect(deleteTaskTransactionally).not.toHaveBeenCalled();
    });

    it("returns error if task does not exist", async () => {
      (db.task.findUnique as jest.Mock).mockResolvedValueOnce(null);

      const res = await deleteTaskAction({ orgSlug: ORG_SLUG, taskId: "task_missing" });
      expect(res.success).toBe(false);
      expect(res.error).toBe("Task not found.");
      expect(deleteTaskTransactionally).not.toHaveBeenCalled();
    });

    it("refuses to delete a task belonging to a different tenant", async () => {
      (db.task.findUnique as jest.Mock).mockResolvedValueOnce({
        id: "task_foreign",
        projectId: "proj_other",
        project: { orgId: "other_org_999" },
      });

      const res = await deleteTaskAction({ orgSlug: ORG_SLUG, taskId: "task_foreign" });
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/does not belong to organization/);
      expect(deleteTaskTransactionally).not.toHaveBeenCalled();
    });

    it("deletes task transactionally and revalidates caches for authorized tenant", async () => {
      (db.task.findUnique as jest.Mock).mockResolvedValueOnce({
        id: "task_1",
        projectId: "proj_1",
        project: { orgId: ORG_ID },
      });

      const res = await deleteTaskAction({ orgSlug: ORG_SLUG, taskId: "task_1" });
      expect(res.success).toBe(true);
      expect(res.taskId).toBe("task_1");
      expect(deleteTaskTransactionally).toHaveBeenCalledWith("task_1");
      expect(revalidatePath).toHaveBeenCalledWith(`/org/${ORG_SLUG}/tasks`);
      expect(revalidatePath).toHaveBeenCalledWith(`/org/${ORG_SLUG}/projects/proj_1`);
    });
  });

  describe("deleteMultipleTasksAction", () => {
    it("rejects unauthenticated requests", async () => {
      (auth as jest.Mock).mockResolvedValueOnce(null);

      const res = await deleteMultipleTasksAction({
        orgSlug: ORG_SLUG,
        taskIds: ["task_1"],
      });
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Unauthorized/);
    });

    it("rejects empty task IDs", async () => {
      const res = await deleteMultipleTasksAction({
        orgSlug: ORG_SLUG,
        taskIds: [],
      });
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/No tasks specified/);
    });

    it("queries db scoped strictly to tenant and deletes all authorized tasks", async () => {
      (db.task.findMany as jest.Mock).mockResolvedValueOnce([
        { id: "task_1", projectId: "proj_1" },
        { id: "task_2", projectId: "proj_1" },
        { id: "task_3", projectId: "proj_2" },
      ]);

      const res = await deleteMultipleTasksAction({
        orgSlug: ORG_SLUG,
        taskIds: ["task_1", "task_2", "task_3", "task_foreign_9"],
      });

      expect(db.task.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: ["task_1", "task_2", "task_3", "task_foreign_9"] },
          project: { orgId: ORG_ID },
        },
        select: { id: true, projectId: true },
      });

      expect(deleteTaskTransactionally).toHaveBeenCalledWith("task_1");
      expect(deleteTaskTransactionally).toHaveBeenCalledWith("task_2");
      expect(deleteTaskTransactionally).toHaveBeenCalledWith("task_3");
      expect(deleteTaskTransactionally).not.toHaveBeenCalledWith("task_foreign_9");

      expect(res.success).toBe(true);
      expect(res.deletedCount).toBe(3);
      expect(res.deletedIds).toEqual(["task_1", "task_2", "task_3"]);

      expect(revalidatePath).toHaveBeenCalledWith(`/org/${ORG_SLUG}/tasks`);
      expect(revalidatePath).toHaveBeenCalledWith(`/org/${ORG_SLUG}/projects/proj_1`);
      expect(revalidatePath).toHaveBeenCalledWith(`/org/${ORG_SLUG}/projects/proj_2`);
    });
  });
});
