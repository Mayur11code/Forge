// src/tests/e2e/m9-crawler.spec.ts
/**
 * Milestone M9 End-to-End Navigation Crawler & UX Verification Suite
 * (Protocol UPPR Rev 4.1)
 *
 * Covers:
 * - PW-M9-01: 9-Route Sidebar Navigation Crawler & URL Normalization
 * - PW-M9-02: Legacy Uppercase Case-Redirect & Query Param Preservation (/Tasks -> /tasks)
 * - PW-M9-03: Commercial UX Decommission Verification (No Upgrade CTA, No Razorpay Script, Team Preview Badges)
 * - PW-M9-04: UI State Completeness (EmptyState render on empty views & Cross-Tenant 404 Defense)
 */

import "dotenv/config";
import { test, expect, Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import bcrypt from "bcryptjs";

const RUN_ID = `m9_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
const PASSWORD = "Password123!@#";

// Direct DB connection for fixtures and cleanup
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

test.describe.serial("Milestone M9 Navigation, Usability & Commercial Reset Suite", () => {
  const userEmail = `m9_admin_${RUN_ID}@example.com`;
  const foreignUserEmail = `m9_foreign_${RUN_ID}@example.com`;
  const primaryOrgSlug = `m9-org-${RUN_ID}`;
  const foreignOrgSlug = `m9-foreign-${RUN_ID}`;

  test.beforeAll(async () => {
    const hashedPassword = await bcrypt.hash(PASSWORD, 10);

    // 1. Seed Primary Org and Admin User
    const adminUser = await prisma.user.create({
      data: {
        id: `clh${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}admn`.slice(0, 25),
        email: userEmail,
        name: "M9 Test Lead",
        password: hashedPassword,
      },
    });
    usersToCleanup.push(adminUser.id);

    const primaryOrg = await prisma.organization.create({
      data: {
        id: `org_m9_${RUN_ID}`,
        slug: primaryOrgSlug,
        name: "M9 Testing Org",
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

    // 2. Seed Foreign User and Foreign Org for Cross-Tenant Checks
    const foreignUser = await prisma.user.create({
      data: {
        id: `clh${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}frgn`.slice(0, 25),
        email: foreignUserEmail,
        name: "M9 Foreign User",
        password: hashedPassword,
      },
    });
    usersToCleanup.push(foreignUser.id);

    const foreignOrg = await prisma.organization.create({
      data: {
        id: `org_m9_f_${RUN_ID}`,
        slug: foreignOrgSlug,
        name: "M9 Foreign Org",
      },
    });
    orgsToCleanup.push(foreignOrg.id);

    await prisma.membership.create({
      data: {
        userId: foreignUser.id,
        role: "MEMBER",
        orgId: foreignOrg.id,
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

  async function loginAsForeign(page: Page, targetUrl?: string) {
    const callback = targetUrl ? `?callbackUrl=${encodeURIComponent(targetUrl)}` : "";
    await page.goto(`/login${callback}`);
    await page.waitForLoadState("domcontentloaded");
    await page.fill('input[type="email"]', foreignUserEmail);
    await page.fill('input[type="password"]', PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => !url.pathname.includes("/login"), { timeout: 30000 });
    await page.waitForLoadState("domcontentloaded");
  }

  // =========================================================================
  // PW-M9-01: 9-Route Sidebar Navigation Crawler & URL Normalization
  // =========================================================================
  test("PW-M9-01: Traverses all 9 primary sidebar destinations cleanly", async ({ page }) => {
    test.setTimeout(180 * 1000);
    await loginAsAdmin(page, `/org/${primaryOrgSlug}/dashboard`);

    const routes = [
      { name: "Dashboard", path: `/org/${primaryOrgSlug}/dashboard` },
      { name: "Projects", path: `/org/${primaryOrgSlug}/projects` },
      { name: "Tasks", path: `/org/${primaryOrgSlug}/tasks` },
      { name: "Workflow", path: `/org/${primaryOrgSlug}/workflows` },
      { name: "Runs", path: `/org/${primaryOrgSlug}/runs` },
      { name: "AI Assistant", path: `/org/${primaryOrgSlug}/ai` },
      { name: "Audit Logs", path: `/org/${primaryOrgSlug}/audit` },
      { name: "Members", path: `/org/${primaryOrgSlug}/members` },
      { name: "Settings", path: `/org/${primaryOrgSlug}/settings` },
    ];

    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    for (const route of routes) {
      await page.goto(route.path, { waitUntil: "domcontentloaded" });

      // Verify URL is canonical lowercase and strictly matches expected path
      const currentUrl = new URL(page.url());
      expect(currentUrl.pathname.toLowerCase()).toBe(route.path.toLowerCase());
      expect(currentUrl.pathname).toBe(route.path);

      // Verify page rendered without uncaught client error boundaries
      await expect(page.getByText("Workspace Error Encountered")).not.toBeVisible();
      await expect(page.getByText("404 · Resource Not Found")).not.toBeVisible();
    }

    expect(pageErrors).toEqual([]);
  });

  // =========================================================================
  // PW-M9-02: Legacy Uppercase Case-Redirect & Query Param Preservation
  // =========================================================================
  test("PW-M9-02: Confirms permanent redirect from /Tasks to canonical /tasks preserving query parameters", async ({ page }) => {
    test.setTimeout(90 * 1000);
    await loginAsAdmin(page);

    const legacyUrlWithParams = `/org/${primaryOrgSlug}/Tasks?filter=IN_PROGRESS&page=2`;
    await page.goto(legacyUrlWithParams);
    await page.waitForLoadState("domcontentloaded");

    const redirectedUrl = new URL(page.url());
    // Destination path must be lowercase /tasks
    expect(redirectedUrl.pathname).toBe(`/org/${primaryOrgSlug}/tasks`);
    // Query parameters must be fully preserved
    expect(redirectedUrl.searchParams.get("filter")).toBe("IN_PROGRESS");
    expect(redirectedUrl.searchParams.get("page")).toBe("2");
  });

  // =========================================================================
  // PW-M9-03: Commercial UX Decommission Verification
  // =========================================================================
  test("PW-M9-03: Verifies absence of Upgrade buttons/checkout scripts and confirms Team Preview presence", async ({ page }) => {
    test.setTimeout(90 * 1000);
    await loginAsAdmin(page, `/org/${primaryOrgSlug}/tasks`);

    // Verify Team Preview badge is visible in header
    await expect(page.getByTestId("header-team-preview")).toBeVisible();
    await expect(page.getByTestId("header-team-preview")).toContainText("Team Preview");

    // Verify Team Preview badge is present in sidebar dock
    await expect(page.getByTestId("team-preview-badge")).toBeVisible();

    // Verify absence of commercial upgrade triggers across views
    const viewsToCheck = [
      `/org/${primaryOrgSlug}/tasks`,
      `/org/${primaryOrgSlug}/dashboard`,
      `/org/${primaryOrgSlug}/projects`,
      `/org/${primaryOrgSlug}/settings`,
    ];

    for (const view of viewsToCheck) {
      await page.goto(view, { waitUntil: "domcontentloaded" });

      // Assert no "Upgrade to Pro" or "Upgrade" commercial CTA buttons exist
      await expect(page.getByRole("button", { name: /upgrade to pro/i })).not.toBeVisible();
      await expect(page.getByRole("button", { name: /^upgrade$/i })).not.toBeVisible();

      // Assert Razorpay checkout script is never loaded in DOM
      const razorpayScripts = await page.locator('script[src*="razorpay"]').count();
      expect(razorpayScripts).toBe(0);
    }
  });

  // =========================================================================
  // PW-M9-04: UI State Completeness & Cross-Tenant Defense
  // =========================================================================
  test("PW-M9-04: Verifies EmptyState rendering on empty views and cross-tenant 404 denial", async ({ page }) => {
    test.setTimeout(90 * 1000);
    page.on("console", (msg) => console.log("[BROWSER CONSOLE]", msg.type(), msg.text()));
    page.on("pageerror", (err) => console.log("[PAGE ERROR]", err.message));

    // 1. Visit empty projects view as admin
    await loginAsAdmin(page, `/org/${primaryOrgSlug}/projects`);
    await expect(page.getByTestId("empty-state")).toBeVisible();
    await expect(page.getByText("No projects created yet")).toBeVisible();

    // 2. Visit empty workflows view as admin
    await page.goto(`/org/${primaryOrgSlug}/workflows`, { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("empty-state")).toBeVisible();
    await expect(page.getByText("No workflows authored yet")).toBeVisible();

    // 3. Cross-Tenant Defense: foreign user attempts to visit primary org's workflows & tasks
    await page.context().clearCookies();
    await loginAsForeign(page);

    // Cross-tenant access to primary org workflows must yield 404 (Fail-closed isolation)
    await page.goto(`/org/${primaryOrgSlug}/workflows`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("[ 404 ] // TARGET_NODE_NOT_FOUND")).toBeVisible();
    await expect(page.locator("h1")).toContainText("Lost in the compute graph");
    await expect(page.getByText("STATUS: 404 NOT FOUND")).toBeVisible();

    // Cross-tenant access to primary org tasks must yield 404 (Fail-closed isolation)
    await page.goto(`/org/${primaryOrgSlug}/tasks`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("[ 404 ] // TARGET_NODE_NOT_FOUND")).toBeVisible();
    await expect(page.locator("h1")).toContainText("Lost in the compute graph");
  });
});
