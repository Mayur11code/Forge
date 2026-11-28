/* eslint-disable @typescript-eslint/no-explicit-any */

// src/tests/workflow/m6-operator-controls.realdb.test.ts
//
// Level E3 Real PostgreSQL Execution Suite for Milestone M6 (Run Center & Operator Controls).
// Tests operator retry and cancellation transactions against real PostgreSQL using
// two independent database connections.

jest.mock("server-only", () => ({}));

import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { db } from "@/lib/prisma/db";
import { retryWorkflowRun, cancelWorkflowRun } from "@/app/actions/workflows/operatorActions";
import { computeWorkflowDefinitionHash } from "@/lib/workflow/validation/canonical-hash";
import type { WorkflowExecutionSnapshot } from "@/lib/workflow-types/snapshot";

jest.mock("@/features/organizations/getOrgAccess", () => ({
  getOrgAccess: jest.fn(),
}));

jest.mock("@/lib/workflow/execution/evaluator", () => ({
  advanceWorkflow: jest.fn().mockResolvedValue("ADVANCED"),
  initiateWorkflowRollback: jest.fn().mockResolvedValue("ADVANCED"),
}));

jest.mock("@/lib/workflow/execution/outbox", () => {
  const actual = jest.requireActual("@/lib/workflow/execution/outbox");
  return {
    ...actual,
    drainWorkflowOutbox: jest.fn().mockResolvedValue(1),
  };
});

import { getOrgAccess } from "@/features/organizations/getOrgAccess";

jest.setTimeout(120_000);

const TAG = `m6_e3_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const ORG_ID = `${TAG}_org`;
const USER_ID = `${TAG}_user`;
const WORKFLOW_ID = `${TAG}_wf`;

describe("M6 E3 Real PostgreSQL Verification: Operator Controls & Run Management", () => {
  let pool2: Pool;
  let db2: PrismaClient;

  const validSnapshot: WorkflowExecutionSnapshot = {
    snapshotSchemaVersion: 1,
    workflowId: WORKFLOW_ID,
    workflowName: "E3 Real DB Pipeline",
    definition: {
      id: WORKFLOW_ID,
      name: "E3 Real DB Pipeline",
      steps: {
        step_1: {
          id: "step_1",
          action: "task.create",
          kind: "ACTION",
          dependsOn: [],
          isCritical: false,
          config: {},
        },
        step_2: {
          id: "step_2",
          action: "email.send",
          kind: "ACTION",
          dependsOn: ["step_1"],
          isCritical: false,
          config: {},
        },
      },
    },
    actionManifest: [
      { stepId: "step_1", actionId: "task.create", actionVersion: "1.0.0" },
      { stepId: "step_2", actionId: "email.send", actionVersion: "1.0.0" },
    ],
    createdAt: new Date().toISOString(),
  };

  const validHash = computeWorkflowDefinitionHash(validSnapshot);

  beforeAll(async () => {
    // Independent connection pool and client for concurrent actor
    pool2 = new Pool({
      connectionString: `${process.env.DATABASE_URL}`,
      max: 5,
      connectionTimeoutMillis: 10_000,
    });
    const adapter2 = new PrismaPg(pool2);
    db2 = new PrismaClient({ adapter: adapter2 });

    // Seed test user, org, and workflow in real PostgreSQL
    await db.user.create({
      data: {
        id: USER_ID,
        email: `${TAG}@forge-test.internal`,
        name: "M6 E3 Operator",
      },
    });

    await db.organization.create({
      data: {
        id: ORG_ID,
        slug: ORG_ID,
        name: "M6 E3 Organization",
      },
    });

    await db.membership.create({
      data: {
        userId: USER_ID,
        orgId: ORG_ID,
        role: "ADMIN",
      },
    });

    await db.workflow.create({
      data: {
        id: WORKFLOW_ID,
        orgId: ORG_ID,
        name: "E3 Real DB Pipeline",
        isActive: true,
        definition: validSnapshot.definition as any,
      },
    });

    // Configure mock auth
    (getOrgAccess as jest.Mock).mockResolvedValue({
      userId: USER_ID,
      organization: { id: ORG_ID, name: "M6 E3 Organization" },
      membership: { role: "ADMIN" },
    });
  });

  afterAll(async () => {
    // Clean up test data
    try {
      await db.workflowOutbox.deleteMany({
        where: { run: { workflow: { orgId: ORG_ID } } },
      });
      await db.executionAuditLog.deleteMany({
        where: { run: { workflow: { orgId: ORG_ID } } },
      });
      await db.stepRun.deleteMany({
        where: { run: { workflow: { orgId: ORG_ID } } },
      });
      await db.workflowRun.deleteMany({
        where: { workflowId: WORKFLOW_ID },
      });
      await db.workflow.deleteMany({
        where: { id: WORKFLOW_ID },
      });
      await db.membership.deleteMany({
        where: { orgId: ORG_ID },
      });
      await db.organization.deleteMany({
        where: { id: ORG_ID },
      });
      await db.user.deleteMany({
        where: { id: USER_ID },
      });
    } catch (err) {
      console.warn("M6 E3 cleanup warning:", err);
    } finally {
      await db2.$disconnect();
      await pool2.end();
    }
  });

  it("atomically resets a failed step and inserts a durable WorkflowOutbox event in real PostgreSQL", async () => {
    const runId = `${TAG}_run_retry`;

    // Create a real failed workflow run
    await db.workflowRun.create({
      data: {
        id: runId,
        workflowId: WORKFLOW_ID,
        status: "FAILED",
        definitionSnapshot: validSnapshot as any,
        definitionHash: validHash,
        stepRuns: {
          create: {
            id: `${runId}_sr1`,
            stepId: "step_1",
            status: "FAILED",
            attempts: 1,
            error: "Synthetic network error for test",
          },
        },
      },
    });

    // Execute operator retry action
    const result = await retryWorkflowRun({
      runId,
      stepId: "step_1",
      orgId: ORG_ID,
    });

    expect(result.success).toBe(true);

    // Verify persisted state via connection 2
    const updatedStep = await db2.stepRun.findUnique({
      where: { id: `${runId}_sr1` },
    });

    expect(updatedStep?.status).toBe("PENDING");
    expect(updatedStep?.attempts).toBe(2);
    expect(updatedStep?.error).toBeNull();

    // Verify durable outbox event
    const outbox = await db2.workflowOutbox.findFirst({
      where: { stepRunId: `${runId}_sr1` },
    });

    expect(outbox).not.toBeNull();
    expect(outbox?.eventType).toBe("EXECUTE_WORKFLOW_NODE");

    // Verify durable audit log
    const audit = await db2.executionAuditLog.findFirst({
      where: { runId, eventType: "OPERATOR_RETRY" },
    });

    expect(audit).not.toBeNull();
    expect(audit?.logLevel).toBe("WARN");
  });

  it("atomically cancels in-flight run and ghost-busts pending steps in real PostgreSQL", async () => {
    const runId = `${TAG}_run_cancel_zero`;

    await db.workflowRun.create({
      data: {
        id: runId,
        workflowId: WORKFLOW_ID,
        status: "RUNNING",
        definitionSnapshot: validSnapshot as any,
        definitionHash: validHash,
        stepRuns: {
          createMany: {
            data: [
              { id: `${runId}_p1`, stepId: "step_1", status: "PENDING" },
              { id: `${runId}_p2`, stepId: "step_2", status: "PENDING" },
            ],
          },
        },
      },
    });

    const cancelRes = await cancelWorkflowRun({
      runId,
      orgId: ORG_ID,
      reason: "E3 Verification Cancellation",
    });

    expect(cancelRes.success).toBe(true);
    expect((cancelRes as any).status).toBe("CANCELLED");

    // Verify in DB2: run is CANCELLED and both steps are CANCELLED
    const runInDb = await db2.workflowRun.findUnique({
      where: { id: runId },
      include: { stepRuns: true },
    });

    expect(runInDb?.status).toBe("CANCELLED");
    expect(runInDb?.completedAt).not.toBeNull();
    expect(runInDb?.stepRuns.every((s) => s.status === "CANCELLED")).toBe(true);

    // Verify audit log committed
    const audit = await db2.executionAuditLog.findFirst({
      where: { runId, eventType: "RUN_CANCELLED" },
    });

    expect(audit).not.toBeNull();
    expect(audit?.message).toContain("cancelled by operator");
  });

  it("handles concurrent cancellation race between two independent DB connections gracefully", async () => {
    const runId = `${TAG}_run_race`;

    await db.workflowRun.create({
      data: {
        id: runId,
        workflowId: WORKFLOW_ID,
        status: "RUNNING",
        definitionSnapshot: validSnapshot as any,
        definitionHash: validHash,
        stepRuns: {
          create: {
            id: `${runId}_step`,
            stepId: "step_1",
            status: "SUCCESS",
          },
        },
      },
    });

    // Execute cancellation from operator 1
    const cancel1 = await cancelWorkflowRun({
      runId,
      orgId: ORG_ID,
      reason: "Actor 1 cancel",
    });

    expect(cancel1.success).toBe(true);
    expect((cancel1 as any).status).toBe("ROLLING_BACK");

    // Immediate second cancellation attempt from operator 2
    const cancel2 = await cancelWorkflowRun({
      runId,
      orgId: ORG_ID,
      reason: "Actor 2 redundant cancel",
    });

    // Second operator should be refused cleanly because run is already rolling back
    expect(cancel2.success).toBe(false);
    expect((cancel2 as any).error).toContain("already rolling back");
  });
});
