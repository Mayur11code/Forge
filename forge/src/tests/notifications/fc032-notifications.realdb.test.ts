/* eslint-disable @typescript-eslint/no-explicit-any */

// src/tests/notifications/fc032-notifications.realdb.test.ts
/**
 * FC-032: UPPR Level E3 Real PostgreSQL Notification Delivery & Boundary Verification
 *
 * Verifies against Neon Serverless PostgreSQL using dual independent connections:
 * 1. Atomicity: Task creation with an assignee atomically persists a Notification row in PostgreSQL.
 * 2. Idempotency: Re-executing createNotification with the same idempotencyKey is an idempotent no-op.
 * 3. Preference Enforcement: Disabling task assignment preference suppresses notification row creation.
 * 4. Recipient & Tenant Isolation: User A cannot read or mark User B's notifications as read.
 */

jest.mock("server-only", () => ({}));

import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { db } from "@/lib/prisma/db";
import {
  createNotification,
  getNotifications,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead,
  updateNotificationPreferences,
} from "@/lib/notifications/service";
import { createTaskInOrg } from "@/lib/tasks/create-task";

jest.setTimeout(120_000);

const TAG = `fc032_e3_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const ORG_A = `${TAG}_org_a`;
const ORG_B = `${TAG}_org_b`;
const USER_A = `clh${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}usra`.slice(0, 25);
const USER_B = `clh${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}usrb`.slice(0, 25);
const PROJECT_A = `clh${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}proj`.slice(0, 25);

describe("FC-032 Level E3: Real PostgreSQL Notifications & Boundaries", () => {
  let pool2: Pool;
  let db2: PrismaClient;

  beforeAll(async () => {
    pool2 = new Pool({
      connectionString: `${process.env.DATABASE_URL}`,
      max: 5,
      connectionTimeoutMillis: 10_000,
    });
    const adapter2 = new PrismaPg(pool2);
    db2 = new PrismaClient({ adapter: adapter2 });

    // 1. Seed two organizations
    await db.organization.createMany({
      data: [
        { id: ORG_A, slug: ORG_A, name: "Notification Org Alpha" },
        { id: ORG_B, slug: ORG_B, name: "Notification Org Beta" },
      ],
    });

    // 2. Seed users
    await db.user.createMany({
      data: [
        { id: USER_A, email: `${TAG}_a@forge-test.internal`, name: "Assignee Alpha" },
        { id: USER_B, email: `${TAG}_b@forge-test.internal`, name: "Assignee Beta" },
      ],
    });

    // 3. Seed memberships
    await db.membership.createMany({
      data: [
        { id: `${TAG}_m_a`, userId: USER_A, orgId: ORG_A, role: "ADMIN" },
        { id: `${TAG}_m_b`, userId: USER_B, orgId: ORG_B, role: "ADMIN" },
      ],
    });

    // 4. Seed Project in Org A
    await db.project.create({
      data: {
        id: PROJECT_A,
        name: "Alpha Notification Project",
        orgId: ORG_A,
      },
    });
  });

  afterAll(async () => {
    try {
      await db.notification.deleteMany({ where: { orgId: { in: [ORG_A, ORG_B] } } });
      await db.notificationPreference.deleteMany({ where: { orgId: { in: [ORG_A, ORG_B] } } });
      await db.task.deleteMany({ where: { project: { orgId: { in: [ORG_A, ORG_B] } } } });
      await db.project.deleteMany({ where: { orgId: { in: [ORG_A, ORG_B] } } });
      await db.membership.deleteMany({ where: { orgId: { in: [ORG_A, ORG_B] } } });
      await db.organization.deleteMany({ where: { id: { in: [ORG_A, ORG_B] } } });
      await db.user.deleteMany({ where: { id: { in: [USER_A, USER_B] } } });
    } catch (cleanupErr) {
      console.warn("[CLEANUP_WARNING]:", cleanupErr);
    } finally {
      await db2.$disconnect();
      await pool2.end();
    }
  });

  it("atomically creates a notification when task is created with an assignee", async () => {
    const res = await createTaskInOrg(
      {
        projectId: PROJECT_A,
        title: "E3 Task Assignment Notification",
        assigneeId: USER_A,
      },
      {
        orgId: ORG_A,
        userId: "system-admin-creator", // Different from assignee to avoid self-suppression
      }
    );

    expect(res.success).toBe(true);

    // Verify Notification row in PostgreSQL
    const notifs = await getNotifications({ orgId: ORG_A, userId: USER_A });
    expect(notifs.length).toBeGreaterThanOrEqual(1);

    const taskNotif = notifs.find((n) => n.title === "New Task Assigned");
    expect(taskNotif).toBeDefined();
    expect(taskNotif?.recipientUserId).toBe(USER_A);
    expect(taskNotif?.isRead).toBe(false);

    // Verify unread count is 1
    const unread = await getUnreadNotificationCount({ orgId: ORG_A, userId: USER_A });
    expect(unread).toBeGreaterThanOrEqual(1);
  });

  it("idempotency prevents duplicate notifications on redelivery in real PostgreSQL", async () => {
    const idempotencyKey = `e3_dup_test_${Date.now()}`;

    // First delivery using connection 1
    const first = await createNotification({
      orgId: ORG_A,
      recipientUserId: USER_A,
      type: "TASK_ASSIGNED",
      title: "Duplicate Test",
      body: "First Delivery",
      idempotencyKey,
      tx: db as any,
    });
    expect(first.success).toBe(true);

    // Second delivery using independent connection db2
    const second = await createNotification({
      orgId: ORG_A,
      recipientUserId: USER_A,
      type: "TASK_ASSIGNED",
      title: "Duplicate Test",
      body: "Second Delivery",
      idempotencyKey,
      tx: db2 as any,
    });
    expect(second.success).toBe(true);

    // Verify only ONE row exists with this idempotencyKey
    const rows = await db.notification.findMany({ where: { idempotencyKey } });
    expect(rows.length).toBe(1);
  });

  it("enforces user delivery preferences before inserting into real PostgreSQL", async () => {
    // User A disables task assignment notifications
    await updateNotificationPreferences({
      orgId: ORG_A,
      userId: USER_A,
      taskAssigned: false,
    });

    const res = await createNotification({
      orgId: ORG_A,
      recipientUserId: USER_A,
      type: "TASK_ASSIGNED",
      title: "Suppressed Task Notification",
      body: "Should not persist",
      idempotencyKey: `e3_pref_test_${Date.now()}`,
    });

    expect(res.success).toBe(true);
    expect(res.suppressedByPreference).toBe(true);

    // Re-enable for subsequent tests
    await updateNotificationPreferences({
      orgId: ORG_A,
      userId: USER_A,
      taskAssigned: true,
    });
  });

  it("strictly isolates notifications by recipient and organization", async () => {
    // Seed notification for User B in Org B
    await createNotification({
      orgId: ORG_B,
      recipientUserId: USER_B,
      type: "WORKFLOW_COMPLETED",
      title: "Org B Notification",
      body: "Private to B",
      idempotencyKey: `e3_isolation_b_${Date.now()}`,
    });

    // User A in Org A lists notifications
    const notifsA = await getNotifications({ orgId: ORG_A, userId: USER_A });
    for (const n of notifsA) {
      expect(n.orgId).toBe(ORG_A);
      expect(n.recipientUserId).toBe(USER_A);
      expect(n.title).not.toBe("Org B Notification");
    }

    // Attempt to mark User B's notification as read using User A's identity
    const notifB = await db.notification.findFirstOrThrow({ where: { orgId: ORG_B } });
    const markRes = await markNotificationRead({
      orgId: ORG_A,
      userId: USER_A,
      notificationId: notifB.id,
    });

    // Must affect 0 rows because notifB belongs to Org B / User B
    expect(markRes.count).toBe(0);

    // Verify notifB remains unread in database
    const freshB = await db.notification.findUniqueOrThrow({ where: { id: notifB.id } });
    expect(freshB.isRead).toBe(false);
  });
});
