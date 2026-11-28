// src/tests/e2e/m8-journeys.spec.ts
/**
 * Milestone M8 End-to-End Browser Acceptance Suite (Protocol UPPR Rev 4.1)
 *
 * Covers:
 * - PW-M8-01: Organization Audit Log Viewer (/org/[orgId]/audit) & Cross-Tenant Defense
 * - PW-M8-02: Header Notification Popover, Read Operations, & Delivery Preferences
 * - PW-M8-03: Task Attachment Deletion UX & Vector Tombstone Confirmation
 */

import "dotenv/config";
import { test, expect, Page } from "@playwright/test";
import { PrismaClient, Prisma } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import bcrypt from "bcryptjs";
import { computeWorkflowDefinitionHash } from "@/lib/workflow/validation/canonical-hash";
import type { WorkflowExecutionSnapshot } from "@/lib/workflow-types/snapshot";

const RUN_ID = `m8_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
const PASSWORD = "Password123!@#";

// Direct DB connection for test fixtures and reliable cleanup
const connectionString = process.env.DATABASE_URL!;
const pool = new pg.Pool({ connectionString, max: 2, connectionTimeoutMillis: 10000 });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const orgsToCleanup: string[] = [];
const usersToCleanup: string[] = [];

test.afterAll(async () => {
  try {
    if (orgsToCleanup.length > 0) {
      await prisma.notification.deleteMany({ where: { orgId: { in: orgsToCleanup } } });
      await prisma.notificationPreference.deleteMany({ where: { orgId: { in: orgsToCleanup } } });
      await prisma.securityAuditEvent.deleteMany({ where: { orgId: { in: orgsToCleanup } } });
      await prisma.executionAuditLog.deleteMany({ where: { run: { workflow: { orgId: { in: orgsToCleanup } } } } });
      await prisma.stepRun.deleteMany({ where: { run: { workflow: { orgId: { in: orgsToCleanup } } } } });
      await prisma.workflowRun.deleteMany({ where: { workflow: { orgId: { in: orgsToCleanup } } } });
      await prisma.workflow.deleteMany({ where: { orgId: { in: orgsToCleanup } } });
      await prisma.attachment.deleteMany({ where: { task: { project: { orgId: { in: orgsToCleanup } } } } });
      await prisma.vectorEntityHead.deleteMany({ where: { orgId: { in: orgsToCleanup } } });
      await prisma.domainOutboxEvent.deleteMany({ where: { orgId: { in: orgsToCleanup } } });
      await prisma.task.deleteMany({ where: { project: { orgId: { in: orgsToCleanup } } } });
      await prisma.project.deleteMany({ where: { orgId: { in: orgsToCleanup } } });
      await prisma.membership.deleteMany({ where: { orgId: { in: orgsToCleanup } } });
      await prisma.organization.deleteMany({ where: { id: { in: orgsToCleanup } } });
    }

    if (usersToCleanup.length > 0) {
      await prisma.membership.deleteMany({ where: { userId: { in: usersToCleanup } } });
      await prisma.user.deleteMany({ where: { id: { in: usersToCleanup } } });
    }
  } catch (err) {
    console.warn("[CLEANUP_WARNING]:", err);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
});

test.describe.serial("Milestone M8 Browser E2E Acceptance Suite", () => {
  const userEmail = `m8_admin_${RUN_ID}@example.com`;
  const foreignUserEmail = `m8_foreign_${RUN_ID}@example.com`;
  const primaryOrgSlug = `m8-org-${RUN_ID}`;
  const foreignOrgSlug = `m8-foreign-${RUN_ID}`;

  let taskId: string;
  let projectId: string;

  test.beforeAll(async () => {
    const hashedPassword = await bcrypt.hash(PASSWORD, 10);

    // 1. Seed Primary Org and Admin User
    const adminUser = await prisma.user.create({
      data: {
        id: `clh${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}admn`.slice(0, 25),
        email: userEmail,
        name: "M8 Lead Admin",
        password: hashedPassword,
      },
    });
    usersToCleanup.push(adminUser.id);

    const primaryOrg = await prisma.organization.create({
      data: {
        id: `org_m8_${RUN_ID}`,
        slug: primaryOrgSlug,
        name: "M8 Core Platform",
      },
    });
    orgsToCleanup.push(primaryOrg.id);

    await prisma.membership.create({
      data: {
        userId: adminUser.id,
        orgId: primaryOrg.id,
        role: "ADMIN",
      },
    });

    // 2. Seed Foreign Org and User (for tenant boundary testing)
    const foreignUser = await prisma.user.create({
      data: {
        id: `clh${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}frgn`.slice(0, 25),
        email: foreignUserEmail,
        name: "Foreign User",
        password: hashedPassword,
      },
    });
    usersToCleanup.push(foreignUser.id);

    const foreignOrg = await prisma.organization.create({
      data: {
        id: `org_frgn_${RUN_ID}`,
        slug: foreignOrgSlug,
        name: "Foreign Org Alpha",
      },
    });
    orgsToCleanup.push(foreignOrg.id);

    await prisma.membership.create({
      data: {
        userId: foreignUser.id,
        orgId: foreignOrg.id,
        role: "ADMIN",
      },
    });

    // 3. Seed Workflow and Audit Log in Primary Org
    const wf = await prisma.workflow.create({
      data: {
        id: `wf_${RUN_ID}`,
        orgId: primaryOrg.id,
        name: "Production Ingestion Pipeline",
      },
    });

    const snapshot: WorkflowExecutionSnapshot = {
      snapshotSchemaVersion: 1,
      workflowId: wf.id,
      workflowName: wf.name,
      definition: {
        id: wf.id,
        name: wf.name,
        steps: {
          step_1: { id: "step_1", action: "task.create", kind: "ACTION", dependsOn: [], isCritical: false, config: {} },
        },
      },
      actionManifest: [{ stepId: "step_1", actionId: "task.create", actionVersion: "1.0.0" }],
      createdAt: new Date().toISOString(),
    };
    const definitionHash = computeWorkflowDefinitionHash(snapshot);

    const run = await prisma.workflowRun.create({
      data: {
        id: `run_${RUN_ID}`,
        workflowId: wf.id,
        definitionSnapshot: snapshot as unknown as Prisma.InputJsonValue,
        definitionHash,
      },
    });

    const stepRun = await prisma.stepRun.create({
      data: {
        id: `sr_${RUN_ID}`,
        runId: run.id,
        stepId: "step_1",
        status: "SUCCESS",
      },
    });

    await prisma.executionAuditLog.createMany({
      data: [
        {
          runId: run.id,
          stepId: stepRun.id,
          logLevel: "INFO",
          eventType: "STEP_COMPLETED",
          message: "Step 1 executed successfully",
          payload: { operatorUserId: adminUser.id, target: "s3://forge-lake" },
        },
        {
          runId: run.id,
          stepId: stepRun.id,
          logLevel: "WARN",
          eventType: "COMPENSATION_COMPLETED",
          message: "Compensated rollback completed",
          payload: { operatorUserId: adminUser.id },
        },
      ],
    });

    await prisma.securityAuditEvent.create({
      data: {
        orgId: primaryOrg.id,
        actorUserId: adminUser.id,
        eventType: "SSRF_BLOCKED",
        entityType: "Webhook",
        entityId: "wh_test_1",
        status: "SECURITY_BLOCKED",
        message: "Blocked outbound request to loopback",
        metadata: { target: "127.0.0.1" },
      },
    });

    // 4. Seed In-App Notifications for Admin
    await prisma.notification.createMany({
      data: [
        {
          orgId: primaryOrg.id,
          recipientUserId: adminUser.id,
          type: "TASK_ASSIGNED",
          title: "New Task Assigned",
          body: "You have been assigned to High-Priority Security Fix.",
          actionUrl: `/org/${primaryOrgSlug}/dashboard`,
          idempotencyKey: `notif_pw_1_${RUN_ID}`,
        },
        {
          orgId: primaryOrg.id,
          recipientUserId: adminUser.id,
          type: "WORKFLOW_FAILED",
          title: "Workflow Run Failed",
          body: "Production Ingestion Pipeline failed at step 1.",
          actionUrl: `/org/${primaryOrgSlug}/runs`,
          idempotencyKey: `notif_pw_2_${RUN_ID}`,
        },
      ],
    });

    // 5. Seed Project, Task, and Attachment for Deletion Test
    const project = await prisma.project.create({
      data: {
        id: `clh${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}proj`.slice(0, 25),
        name: "Core Platform Attachments",
        orgId: primaryOrg.id,
      },
    });
    projectId = project.id;

    const task = await prisma.task.create({
      data: {
        id: `clh${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}task`.slice(0, 25),
        title: "Test Task with Deletable Attachment",
        projectId: project.id,
      },
    });
    taskId = task.id;

    await prisma.attachment.create({
      data: {
        id: `att_${RUN_ID}`,
        taskId: task.id,
        name: "test-deployment-diagram.png",
        size: 204800,
        fileKey: `key_test_${RUN_ID}`,
        url: `https://utfs.io/f/key_test_${RUN_ID}`,
      },
    });
  });

  async function loginAsAdmin(page: Page, targetUrl?: string) {
    const callback = targetUrl ? `?callbackUrl=${encodeURIComponent(targetUrl)}` : "";
    await page.goto(`/login${callback}`);
    await page.waitForLoadState("domcontentloaded");
    await page.fill('input[type="email"]', userEmail);
    await page.fill('input[type="password"]', PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => !url.pathname.includes("/login"), { timeout: 30000 });
    await page.waitForLoadState("domcontentloaded");
  }

  // =========================================================================
  // PW-M8-01: Organization Audit Log Viewer & Cross-Tenant Defense
  // =========================================================================
  test("PW-M8-01: Inspect audit logs, apply filters, open payload dialog, and verify cross-tenant denial", async ({ page }) => {
    await loginAsAdmin(page, `/org/${primaryOrgSlug}/audit`);

    // 1. Audit Viewer Header and Tenancy
    await expect(page.locator("h1")).toContainText(/Organization Execution & Security Audit/i);
    await expect(page.getByText(`Tenant: M8 Core Platform`)).toBeVisible();

    // 2. Table records render with badges
    await expect(page.getByText("SSRF_BLOCKED")).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("SECURITY_BLOCKED")).toBeVisible();
    await expect(page.getByText("COMPENSATION_COMPLETED")).toBeVisible();
    await expect(page.getByText("STEP_COMPLETED")).toBeVisible();

    // 3. Category filtering: Filter by Security Event
    const categorySelect = page.getByLabel("Event Category Filter");
    await categorySelect.selectOption("SECURITY_EVENT");
    await expect(page.getByText("SSRF_BLOCKED")).toBeVisible();
    await expect(page.getByText("STEP_COMPLETED")).not.toBeVisible();

    // Reset filter
    await categorySelect.selectOption("ALL");
    await expect(page.getByText("STEP_COMPLETED")).toBeVisible();

    // 4. Inspect payload modal
    const payloadButtons = page.getByRole("button", { name: "Payload" });
    await payloadButtons.first().click();
    await expect(page.getByText(/Audit Payload/)).toBeVisible();
    await expect(page.getByText(/All secrets and credentials have been redacted/)).toBeVisible();

    // Close modal
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.getByText(/All secrets and credentials have been redacted/)).not.toBeVisible();

    // 5. Cross-Tenant URL Attack: Attempt to view foreign organization's audit trail
    await page.goto(`/org/${foreignOrgSlug}/audit`);
    // Foreign org returns 404 / not found page
    await expect(page.locator("body")).toContainText(/404|Not Found|This page could not be found/i);
  });

  // =========================================================================
  // PW-M8-02: In-App Notification Feed & Delivery Preferences
  // =========================================================================
  test("PW-M8-02: Open notification bell, verify unread count, mark read, and manage delivery preferences", async ({ page }) => {
    await loginAsAdmin(page, `/org/${primaryOrgSlug}/dashboard`);

    // 1. Notification bell is visible with unread badge
    const bellBtn = page.getByLabel("Open notifications");
    await expect(bellBtn).toBeVisible({ timeout: 15000 });

    const badge = page.getByTestId("unread-badge");
    await expect(badge).toBeVisible();
    await expect(badge).toContainText("2");

    // 2. Click bell to open popover
    await bellBtn.click();
    await expect(page.getByText("New Task Assigned")).toBeVisible();
    await expect(page.getByText("Workflow Run Failed")).toBeVisible();

    // 3. Mark individual notification read
    const markReadButtons = page.getByLabel("Mark notification read");
    await markReadButtons.first().click();

    // Badge decrements to 1
    await expect(badge).toContainText("1");

    // 4. Mark all read
    await page.getByRole("button", { name: "Mark all read" }).click();
    await expect(page.getByTestId("unread-badge")).not.toBeVisible();

    // 5. Delivery Preferences modal
    await page.getByTitle("Delivery preferences").click();
    await expect(page.getByRole("heading", { name: "Delivery Preferences" })).toBeVisible();
    await expect(page.getByText("Task Assignment")).toBeVisible();
    await expect(page.getByText("DEFERRED", { exact: true })).toBeVisible(); // FC-006 explicit notice
    await expect(page.getByText(/Domain verification deferred per owner acceptance/)).toBeVisible();

    // Save preferences
    await page.getByRole("button", { name: "Save Preferences" }).click();
    await expect(page.getByText("Notification preferences updated.")).toBeVisible();
  });

  // =========================================================================
  // PW-M8-03: Attachment Deletion UX with Confirmation Dialog
  // =========================================================================
  test("PW-M8-03: Task detail attachment modal confirms deletion and updates UI upon removal", async ({ page }) => {
    await loginAsAdmin(page, `/org/${primaryOrgSlug}/dashboard`);
    await page.goto(`/org/${primaryOrgSlug}/projects/${projectId}/tasks/${taskId}`);
    await page.waitForLoadState("domcontentloaded");

    // 1. Locate and open Attachments modal
    const attachmentsBtn = page.getByTitle("Manage Task Attachments");
    await expect(attachmentsBtn).toBeVisible({ timeout: 20000 });
    await attachmentsBtn.click();

    // Modal opens listing the attachment
    const modalFileItem = page.getByRole("listitem").getByText("test-deployment-diagram.png");
    await expect(modalFileItem).toBeVisible();

    // 2. Click delete icon
    const deleteBtn = page.getByTitle("Delete Attachment");
    await deleteBtn.click();

    // 3. Confirmation dialog appears with Cancel and Confirm
    await expect(page.getByText("Permanently delete file and purge vector index?")).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirm Delete" })).toBeVisible();

    // Click Cancel -> dialog closes, file remains
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(modalFileItem).toBeVisible();
    await expect(page.getByText("Permanently delete file and purge vector index?")).not.toBeVisible();

    // 4. Re-open delete confirmation and execute
    await deleteBtn.click();
    await page.getByRole("button", { name: "Confirm Delete" }).click();

    // File is removed from the DOM
    await expect(modalFileItem).not.toBeVisible({ timeout: 15000 });
    await expect(page.getByText("No attachments linked yet")).toBeVisible();
  });
});
