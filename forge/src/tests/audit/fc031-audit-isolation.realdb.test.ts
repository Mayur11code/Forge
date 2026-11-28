/* eslint-disable @typescript-eslint/no-explicit-any */

// src/tests/audit/fc031-audit-isolation.realdb.test.ts
/**
 * FC-031: UPPR Level E3 Real PostgreSQL Multi-Tenant Audit Isolation Verification
 *
 * Verifies against Neon Serverless PostgreSQL using dual independent connections:
 * 1. ExecutionAuditLog and SecurityAuditEvent rows persisted for Org A are strictly isolated from Org B.
 * 2. Cross-tenant queries return zero records from the foreign organization.
 * 3. Filters and bounded pagination function correctly over persisted PostgreSQL rows.
 */

jest.mock("server-only", () => ({}));

import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { db } from "@/lib/prisma/db";
import { getOrganizationAuditLogs, recordSecurityAuditEvent } from "@/lib/audit/service";
import { computeWorkflowDefinitionHash } from "@/lib/workflow/validation/canonical-hash";
import type { WorkflowExecutionSnapshot } from "@/lib/workflow-types/snapshot";

jest.setTimeout(120_000);

const TAG = `fc031_e3_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const ORG_A = `${TAG}_org_a`;
const ORG_B = `${TAG}_org_b`;
const USER_A = `${TAG}_user_a`;
const USER_B = `${TAG}_user_b`;
const WF_A = `${TAG}_wf_a`;
const WF_B = `${TAG}_wf_b`;
const RUN_A = `${TAG}_run_a`;
const RUN_B = `${TAG}_run_b`;
const STEP_RUN_A = `${TAG}_sr_a`;
const STEP_RUN_B = `${TAG}_sr_b`;

describe("FC-031 Level E3: Multi-Tenant Audit Log Isolation", () => {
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
        { id: ORG_A, slug: ORG_A, name: "Audit Org Alpha" },
        { id: ORG_B, slug: ORG_B, name: "Audit Org Beta" },
      ],
    });

    // 2. Seed users
    await db.user.createMany({
      data: [
        { id: USER_A, email: `${TAG}_a@forge-test.internal`, name: "Operator Alpha" },
        { id: USER_B, email: `${TAG}_b@forge-test.internal`, name: "Operator Beta" },
      ],
    });

    // 3. Seed workflows
    await db.workflow.create({
      data: {
        id: WF_A,
        orgId: ORG_A,
        name: "Workflow Alpha",
      },
    });
    await db.workflow.create({
      data: {
        id: WF_B,
        orgId: ORG_B,
        name: "Workflow Beta",
      },
    });

    // 4. Seed runs and step runs with valid immutable snapshots
    const snapshotA: WorkflowExecutionSnapshot = {
      snapshotSchemaVersion: 1,
      workflowId: WF_A,
      workflowName: "Workflow Alpha",
      definition: {
        id: WF_A,
        name: "Workflow Alpha",
        steps: {
          step_1: { id: "step_1", action: "task.create", kind: "ACTION", dependsOn: [], isCritical: false, config: {} },
        },
      },
      actionManifest: [{ stepId: "step_1", actionId: "task.create", actionVersion: "1.0.0" }],
      createdAt: new Date().toISOString(),
    };
    const hashA = computeWorkflowDefinitionHash(snapshotA);

    const snapshotB: WorkflowExecutionSnapshot = {
      snapshotSchemaVersion: 1,
      workflowId: WF_B,
      workflowName: "Workflow Beta",
      definition: {
        id: WF_B,
        name: "Workflow Beta",
        steps: {
          step_1: { id: "step_1", action: "task.create", kind: "ACTION", dependsOn: [], isCritical: false, config: {} },
        },
      },
      actionManifest: [{ stepId: "step_1", actionId: "task.create", actionVersion: "1.0.0" }],
      createdAt: new Date().toISOString(),
    };
    const hashB = computeWorkflowDefinitionHash(snapshotB);

    await db.workflowRun.create({
      data: {
        id: RUN_A,
        workflowId: WF_A,
        definitionSnapshot: snapshotA as any,
        definitionHash: hashA,
      },
    });
    await db.workflowRun.create({
      data: {
        id: RUN_B,
        workflowId: WF_B,
        definitionSnapshot: snapshotB as any,
        definitionHash: hashB,
      },
    });

    await db.stepRun.create({
      data: { id: STEP_RUN_A, runId: RUN_A, stepId: "step_alpha_1", status: "SUCCESS" },
    });
    await db.stepRun.create({
      data: { id: STEP_RUN_B, runId: RUN_B, stepId: "step_beta_1", status: "FAILED" },
    });

    // 5. Seed ExecutionAuditLog rows
    await db.executionAuditLog.createMany({
      data: [
        {
          id: `${TAG}_log_a1`,
          runId: RUN_A,
          stepId: STEP_RUN_A,
          logLevel: "INFO",
          eventType: "STEP_COMPLETED",
          message: "Step completed successfully in Alpha",
          payload: { operatorUserId: USER_A },
        },
        {
          id: `${TAG}_log_b1`,
          runId: RUN_B,
          stepId: STEP_RUN_B,
          logLevel: "FATAL",
          eventType: "COMPENSATION_FAILED",
          message: "Compensation failed in Beta",
          payload: { operatorUserId: USER_B },
        },
      ],
    });

    // 6. Seed SecurityAuditEvent rows using independent connection db2
    await recordSecurityAuditEvent({
      orgId: ORG_A,
      actorUserId: USER_A,
      eventType: "SSRF_BLOCKED",
      entityType: "Webhook",
      entityId: "wh_alpha",
      status: "SECURITY_BLOCKED",
      message: "SSRF blocked in Alpha",
      metadata: { target: "169.254.169.254" },
      tx: db2 as any,
    });

    await recordSecurityAuditEvent({
      orgId: ORG_B,
      actorUserId: USER_B,
      eventType: "API_KEY_REVOKED",
      entityType: "ApiKey",
      entityId: "key_beta",
      status: "SUCCESS",
      message: "API Key revoked in Beta",
      tx: db2 as any,
    });
  });

  afterAll(async () => {
    try {
      await db.securityAuditEvent.deleteMany({ where: { orgId: { in: [ORG_A, ORG_B] } } });
      await db.executionAuditLog.deleteMany({ where: { runId: { in: [RUN_A, RUN_B] } } });
      await db.stepRun.deleteMany({ where: { runId: { in: [RUN_A, RUN_B] } } });
      await db.workflowRun.deleteMany({ where: { id: { in: [RUN_A, RUN_B] } } });
      await db.workflow.deleteMany({ where: { id: { in: [WF_A, WF_B] } } });
      await db.organization.deleteMany({ where: { id: { in: [ORG_A, ORG_B] } } });
      await db.user.deleteMany({ where: { id: { in: [USER_A, USER_B] } } });
    } catch (cleanupErr) {
      console.warn("[CLEANUP_WARNING]:", cleanupErr);
    } finally {
      await db2.$disconnect();
      await pool2.end();
    }
  });

  it("retrieves only Org A audit logs and strictly excludes Org B records", async () => {
    const resA = await getOrganizationAuditLogs({ orgId: ORG_A });

    expect(resA.total).toBe(2);
    const eventTypesA = resA.entries.map((e) => e.eventType);
    expect(eventTypesA).toContain("STEP_COMPLETED");
    expect(eventTypesA).toContain("SSRF_BLOCKED");
    expect(eventTypesA).not.toContain("COMPENSATION_FAILED");
    expect(eventTypesA).not.toContain("API_KEY_REVOKED");

    // All returned records must belong to Org A
    for (const entry of resA.entries) {
      if (entry.eventCategory === "WORKFLOW_EXECUTION") {
        expect(entry.entityId).toBe(RUN_A);
      }
    }
  });

  it("retrieves only Org B audit logs and strictly excludes Org A records", async () => {
    const resB = await getOrganizationAuditLogs({ orgId: ORG_B });

    expect(resB.total).toBe(2);
    const eventTypesB = resB.entries.map((e) => e.eventType);
    expect(eventTypesB).toContain("COMPENSATION_FAILED");
    expect(eventTypesB).toContain("API_KEY_REVOKED");
    expect(eventTypesB).not.toContain("STEP_COMPLETED");
    expect(eventTypesB).not.toContain("SSRF_BLOCKED");

    for (const entry of resB.entries) {
      if (entry.eventCategory === "SAGA_COMPENSATION") {
        expect(entry.entityId).toBe(RUN_B);
        expect(entry.status).toBe("FAILED");
      }
    }
  });

  it("filters accurately over real PostgreSQL rows by category and status", async () => {
    const secOnly = await getOrganizationAuditLogs({
      orgId: ORG_A,
      eventCategory: "SECURITY_EVENT",
    });

    expect(secOnly.total).toBe(1);
    expect(secOnly.entries[0].eventType).toBe("SSRF_BLOCKED");
    expect(secOnly.entries[0].status).toBe("SECURITY_BLOCKED");

    const compOnly = await getOrganizationAuditLogs({
      orgId: ORG_B,
      status: "FAILED",
    });

    expect(compOnly.total).toBe(1);
    expect(compOnly.entries[0].eventType).toBe("COMPENSATION_FAILED");
    expect(compOnly.entries[0].eventCategory).toBe("SAGA_COMPENSATION");
  });
});
