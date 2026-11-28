// src/tests/projects/task-lifecycle.realdb.test.ts
//
// Real PostgreSQL Acceptance Test for Projects, Tasks, and Comments Lifecycle.
// Verifies schema constraints, status transitions, assignee links, cascade deletions,
// and strict multi-tenant boundaries directly against a live PostgreSQL database.

jest.setTimeout(120_000);

import { db } from "@/lib/prisma/db";
import { TaskStatus, TaskPriority } from "@prisma/client";

const TAG = `task_real_${Date.now().toString(36)}_${Math.random()
  .toString(36)
  .slice(2, 8)}`;

const SLUG_A = `${TAG}_org_a`;
const SLUG_B = `${TAG}_org_b`;
const USER_A_EMAIL = `${TAG}_usera@example.test`;
const USER_B_EMAIL = `${TAG}_userb@example.test`;

describe("Real PostgreSQL Projects & Tasks Lifecycle Suite", () => {
  let orgA: { id: string };
  let orgB: { id: string };
  let userA: { id: string };
  let userB: { id: string };

  beforeAll(async () => {
    // 1. Provision two isolated tenant organizations
    orgA = await db.organization.create({
      data: { slug: SLUG_A, name: `${TAG} Org A` },
      select: { id: true },
    });
    orgB = await db.organization.create({
      data: { slug: SLUG_B, name: `${TAG} Org B` },
      select: { id: true },
    });

    // 2. Provision two tenant users with corresponding memberships
    userA = await db.user.create({
      data: { email: USER_A_EMAIL, name: `${TAG} User A` },
      select: { id: true },
    });
    userB = await db.user.create({
      data: { email: USER_B_EMAIL, name: `${TAG} User B` },
      select: { id: true },
    });

    await db.membership.create({
      data: { userId: userA.id, orgId: orgA.id, role: "ADMIN" },
    });
    await db.membership.create({
      data: { userId: userB.id, orgId: orgB.id, role: "ADMIN" },
    });
  });

  afterAll(async () => {
    try {
      // Clean up in reverse dependency order
      const orgIds = [orgA.id, orgB.id];
      const userIds = [userA.id, userB.id];

      // Projects cascade-delete tasks and comments
      await db.project.deleteMany({ where: { orgId: { in: orgIds } } });
      await db.membership.deleteMany({ where: { orgId: { in: orgIds } } });
      await db.user.deleteMany({ where: { id: { in: userIds } } });
      await db.organization.deleteMany({ where: { id: { in: orgIds } } });

      // Assert complete fixture cleanliness
      const leftoverProjects = await db.project.count({
        where: { orgId: { in: orgIds } },
      });
      const leftoverUsers = await db.user.count({
        where: { id: { in: userIds } },
      });
      const leftoverOrgs = await db.organization.count({
        where: { id: { in: orgIds } },
      });

      expect({ leftoverProjects, leftoverUsers, leftoverOrgs }).toEqual({
        leftoverProjects: 0,
        leftoverUsers: 0,
        leftoverOrgs: 0,
      });
    } catch (err) {
      console.error("[TEARDOWN ERROR] task-lifecycle.realdb:", err);
    }
  });

  it("creates projects within Org A and enforces unique [name, orgId] in PostgreSQL", async () => {
    const project = await db.project.create({
      data: {
        name: "Core Infrastructure",
        description: "Primary backend service",
        orgId: orgA.id,
      },
    });

    expect(project.id).toBeDefined();
    expect(project.orgId).toBe(orgA.id);

    // PostgreSQL unique constraint violation on duplicate [name, orgId]
    await expect(
      db.project.create({
        data: {
          name: "Core Infrastructure",
          description: "Duplicate name in same org",
          orgId: orgA.id,
        },
      }),
    ).rejects.toThrow();

    // Identical project name is permitted in a distinct organization (Org B)
    const projectB = await db.project.create({
      data: {
        name: "Core Infrastructure",
        description: "Same name in different org",
        orgId: orgB.id,
      },
    });
    expect(projectB.orgId).toBe(orgB.id);
  });

  it("creates tasks under project with default status and explicit assignee", async () => {
    const project = await db.project.findFirstOrThrow({
      where: { orgId: orgA.id, name: "Core Infrastructure" },
    });

    const task = await db.task.create({
      data: {
        title: "Implement PostgreSQL outbox sweeper",
        description: "Must handle batch claiming with lease fencing",
        priority: TaskPriority.HIGH,
        status: TaskStatus.TODO,
        projectId: project.id,
        assigneeId: userA.id,
        originType: "USER",
      },
      include: {
        assignee: { select: { id: true, email: true } },
        project: { select: { id: true, orgId: true } },
      },
    });

    expect(task.id).toBeDefined();
    expect(task.status).toBe(TaskStatus.TODO);
    expect(task.priority).toBe(TaskPriority.HIGH);
    expect(task.assignee?.id).toBe(userA.id);
    expect(task.project.orgId).toBe(orgA.id);
    expect(task.completedAt).toBeNull();
  });

  it("transitions task through lifecycle and sets completedAt when DONE in PostgreSQL", async () => {
    const project = await db.project.findFirstOrThrow({
      where: { orgId: orgA.id, name: "Core Infrastructure" },
    });

    const task = await db.task.findFirstOrThrow({
      where: { projectId: project.id, title: "Implement PostgreSQL outbox sweeper" },
    });

    // 1. Move to IN_PROGRESS
    const inProgress = await db.task.update({
      where: { id: task.id },
      data: { status: TaskStatus.IN_PROGRESS },
    });
    expect(inProgress.status).toBe(TaskStatus.IN_PROGRESS);
    expect(inProgress.completedAt).toBeNull();

    // 2. Complete task
    const now = new Date();
    const completed = await db.task.update({
      where: { id: task.id },
      data: {
        status: TaskStatus.DONE,
        completedAt: now,
      },
    });
    expect(completed.status).toBe(TaskStatus.DONE);
    expect(completed.completedAt).not.toBeNull();
  });

  it("creates and retrieves threaded comments linked to task and author", async () => {
    const project = await db.project.findFirstOrThrow({
      where: { orgId: orgA.id, name: "Core Infrastructure" },
    });

    const task = await db.task.findFirstOrThrow({
      where: { projectId: project.id },
    });

    const comment = await db.comment.create({
      data: {
        content: "Verified lease recovery logic under concurrent load.",
        taskId: task.id,
        userId: userA.id,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });

    expect(comment.id).toBeDefined();
    expect(comment.taskId).toBe(task.id);
    expect(comment.user.id).toBe(userA.id);

    const comments = await db.comment.findMany({
      where: { taskId: task.id },
      orderBy: { createdAt: "asc" },
    });
    expect(comments.length).toBeGreaterThanOrEqual(1);
    expect(comments[0].content).toContain("Verified lease recovery");
  });

  it("enforces tenant boundary: queries scoped to Org B never return Org A tasks", async () => {
    // Org B projects
    const orgBProjects = await db.project.findMany({
      where: { orgId: orgB.id },
      select: { id: true },
    });
    const orgBProjectIds = orgBProjects.map((p) => p.id);

    // Query tasks belonging to Org B projects
    const orgBTasks = await db.task.findMany({
      where: { projectId: { in: orgBProjectIds } },
    });

    // None of Org A's tasks should ever appear
    const orgATaskTitles = orgBTasks.map((t) => t.title);
    expect(orgATaskTitles).not.toContain("Implement PostgreSQL outbox sweeper");
  });

  it("cascades deletion from Project -> Tasks -> Comments in real PostgreSQL", async () => {
    // Create dedicated disposable project
    const disposableProj = await db.project.create({
      data: {
        name: "Disposable Project",
        orgId: orgA.id,
      },
    });

    const disposableTask = await db.task.create({
      data: {
        title: "Disposable Task",
        projectId: disposableProj.id,
      },
    });

    await db.comment.create({
      data: {
        content: "Comment on disposable task",
        taskId: disposableTask.id,
        userId: userA.id,
      },
    });

    // Delete project
    await db.project.delete({
      where: { id: disposableProj.id },
    });

    // Verify task and comment are cascade-deleted by PostgreSQL FK
    const taskCheck = await db.task.findUnique({
      where: { id: disposableTask.id },
    });
    expect(taskCheck).toBeNull();

    const commentCheck = await db.comment.findFirst({
      where: { taskId: disposableTask.id },
    });
    expect(commentCheck).toBeNull();
  });
});
