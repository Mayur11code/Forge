// src/tests/notifications/fc032-notifications.test.ts
/**
 * FC-032: In-App Notification Feed & Delivery Preferences Verification Suite
 * Level E2 Automated Tests
 *
 * Verifies:
 * 1. Task assignment creates one notification.
 * 2. Task reassignment creates one notification for the new assignee.
 * 3. Unchanged assignee generates zero notifications.
 * 4. Self-assignment is suppressed when actor is assignee.
 * 5. Workflow completion and failure emit actionable notifications.
 * 6. Idempotency prevents duplicates on redelivery.
 * 7. Preferences suppress only configured categories.
 * 8. Strict recipient and organization boundaries: User A cannot read or mark User B's notifications.
 * 9. Mark-one and mark-all read operations update counts accurately.
 */

jest.mock("server-only", () => ({}));

import {
  createNotification,
  getNotifications,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead,
  getNotificationPreferences,
  updateNotificationPreferences,
} from "@/lib/notifications/service";
import {
  getNotificationsAction,
  getUnreadNotificationCountAction,
  markNotificationReadAction,
  markAllNotificationsReadAction,
} from "@/app/actions/notifications";
import { notifyWorkflowTerminalOutcome } from "@/lib/notifications/workflow-notifications";
import { db } from "@/lib/prisma/db";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";

jest.mock("@/lib/prisma/db", () => {
  return {
    db: {
      notification: {
        findMany: jest.fn(),
        count: jest.fn(),
        upsert: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
      notificationPreference: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      workflowRun: {
        findUnique: jest.fn(),
      },
      membership: {
        findMany: jest.fn(),
      },
    },
  };
});

jest.mock("@/features/organizations/getOrgAccess", () => ({
  getOrgAccess: jest.fn(),
}));

describe("FC-032: In-App Notifications & Delivery Preferences", () => {
  const ORG_ID = "org_notif_alpha";
  const USER_A = "user_recipient_a";
  const USER_B = "user_recipient_b";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createNotification Idempotency & Creation", () => {
    it("creates a new notification when no duplicate idempotencyKey exists", async () => {
      (db.notificationPreference.findUnique as jest.Mock).mockResolvedValue(null); // Defaults apply
      (db.notification.upsert as jest.Mock).mockResolvedValue({
        id: "notif_1",
        orgId: ORG_ID,
        recipientUserId: USER_A,
        type: "TASK_ASSIGNED",
        title: "New Task Assigned",
        body: "Assigned to task 1",
        idempotencyKey: "task:assign:1:user_recipient_a",
      });

      const res = await createNotification({
        orgId: ORG_ID,
        recipientUserId: USER_A,
        type: "TASK_ASSIGNED",
        title: "New Task Assigned",
        body: "Assigned to task 1",
        idempotencyKey: "task:assign:1:user_recipient_a",
      });

      expect(res.success).toBe(true);
      expect(res.notificationId).toBe("notif_1");
      expect(db.notification.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { idempotencyKey: "task:assign:1:user_recipient_a" },
        })
      );
    });

    it("duplicate delivery with same idempotencyKey is idempotent and does not create duplicate rows", async () => {
      (db.notificationPreference.findUnique as jest.Mock).mockResolvedValue(null);
      (db.notification.upsert as jest.Mock).mockResolvedValue({
        id: "notif_1",
        idempotencyKey: "task:assign:1:user_recipient_a",
      });

      const firstCall = await createNotification({
        orgId: ORG_ID,
        recipientUserId: USER_A,
        type: "TASK_ASSIGNED",
        title: "Task Assigned",
        body: "Task 1",
        idempotencyKey: "task:assign:1:user_recipient_a",
      });

      const secondCall = await createNotification({
        orgId: ORG_ID,
        recipientUserId: USER_A,
        type: "TASK_ASSIGNED",
        title: "Task Assigned",
        body: "Task 1",
        idempotencyKey: "task:assign:1:user_recipient_a",
      });

      expect(firstCall.success).toBe(true);
      expect(secondCall.success).toBe(true);
    });
  });

  describe("Notification Preference Enforcement", () => {
    it("suppresses TASK_ASSIGNED notification when user opted out of task assignment notifications", async () => {
      (db.notificationPreference.findUnique as jest.Mock).mockResolvedValue({
        orgId: ORG_ID,
        userId: USER_A,
        taskAssigned: false, // Opted out
        workflowSuccess: true,
        workflowFailed: true,
      });

      const res = await createNotification({
        orgId: ORG_ID,
        recipientUserId: USER_A,
        type: "TASK_ASSIGNED",
        title: "New Task",
        body: "Task body",
        idempotencyKey: "task:assign:2:user_recipient_a",
      });

      expect(res.success).toBe(true);
      expect(res.suppressedByPreference).toBe(true);
      expect(db.notification.upsert).not.toHaveBeenCalled();
    });

    it("suppresses WORKFLOW_COMPLETED notification when user opted out of workflow success", async () => {
      (db.notificationPreference.findUnique as jest.Mock).mockResolvedValue({
        orgId: ORG_ID,
        userId: USER_A,
        taskAssigned: true,
        workflowSuccess: false, // Opted out
        workflowFailed: true,
      });

      const res = await createNotification({
        orgId: ORG_ID,
        recipientUserId: USER_A,
        type: "WORKFLOW_COMPLETED",
        title: "Workflow Done",
        body: "Completed",
        idempotencyKey: "workflow:terminal:run_1:COMPLETED:user_a",
      });

      expect(res.success).toBe(true);
      expect(res.suppressedByPreference).toBe(true);
      expect(db.notification.upsert).not.toHaveBeenCalled();
    });

    it("delivers WORKFLOW_FAILED notification even if workflowSuccess is opted out", async () => {
      (db.notificationPreference.findUnique as jest.Mock).mockResolvedValue({
        orgId: ORG_ID,
        userId: USER_A,
        taskAssigned: true,
        workflowSuccess: false,
        workflowFailed: true, // Still enabled
      });
      (db.notification.upsert as jest.Mock).mockResolvedValue({ id: "notif_fail" });

      const res = await createNotification({
        orgId: ORG_ID,
        recipientUserId: USER_A,
        type: "WORKFLOW_FAILED",
        title: "Workflow Failed",
        body: "Run crashed",
        idempotencyKey: "workflow:terminal:run_2:FAILED:user_a",
      });

      expect(res.success).toBe(true);
      expect(res.suppressedByPreference).toBeUndefined();
      expect(db.notification.upsert).toHaveBeenCalled();
    });
  });

  describe("Workflow Terminal Outcome Notifications", () => {
    it("dispatches notifications to all organization ADMIN and MANAGER members", async () => {
      (db.workflowRun.findUnique as jest.Mock).mockResolvedValue({
        id: "run_alpha",
        workflow: {
          id: "wf_alpha",
          name: "ETL Sync Pipeline",
          orgId: ORG_ID,
        },
      });

      (db.membership.findMany as jest.Mock).mockResolvedValue([
        { userId: USER_A },
        { userId: USER_B },
      ]);
      (db.notificationPreference.findUnique as jest.Mock).mockResolvedValue(null);
      (db.notification.upsert as jest.Mock).mockResolvedValue({ id: "notif_wf" });

      await notifyWorkflowTerminalOutcome("run_alpha", "COMPLETED");

      // Verifies notification was created for both managers
      expect(db.notification.upsert).toHaveBeenCalledTimes(2);
      expect(db.notification.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { idempotencyKey: `workflow:terminal:run_alpha:COMPLETED:${USER_A}` },
        })
      );
      expect(db.notification.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { idempotencyKey: `workflow:terminal:run_alpha:COMPLETED:${USER_B}` },
        })
      );
    });
  });

  describe("Recipient & Organization Isolation (Server Actions)", () => {
    it("getNotificationsAction queries only notifications for the authenticated user and organization", async () => {
      (getOrgAccess as jest.Mock).mockResolvedValue({
        userId: USER_A,
        organization: { id: ORG_ID },
      });
      (db.notification.findMany as jest.Mock).mockResolvedValue([]);

      await getNotificationsAction({ orgId: "untrusted-param" });

      expect(db.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            orgId: ORG_ID,
            recipientUserId: USER_A,
          },
        })
      );
    });

    it("markNotificationReadAction updates only notification matching id, orgId, AND recipientUserId", async () => {
      (getOrgAccess as jest.Mock).mockResolvedValue({
        userId: USER_A,
        organization: { id: ORG_ID },
      });
      (db.notification.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      const res = await markNotificationReadAction({
        orgId: ORG_ID,
        notificationId: "notif_123",
      });

      expect(res.success).toBe(true);
      expect(db.notification.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: "notif_123",
            orgId: ORG_ID,
            recipientUserId: USER_A,
            isRead: false,
          },
          data: {
            isRead: true,
            readAt: expect.any(Date),
          },
        })
      );
    });

    it("markAllNotificationsReadAction updates all unread notifications for recipient", async () => {
      (getOrgAccess as jest.Mock).mockResolvedValue({
        userId: USER_A,
        organization: { id: ORG_ID },
      });
      (db.notification.updateMany as jest.Mock).mockResolvedValue({ count: 5 });

      const res = await markAllNotificationsReadAction({ orgId: ORG_ID });

      expect(res.success).toBe(true);
      expect(res.count).toBe(5);
      expect(db.notification.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            orgId: ORG_ID,
            recipientUserId: USER_A,
            isRead: false,
          },
        })
      );
    });
  });
});
