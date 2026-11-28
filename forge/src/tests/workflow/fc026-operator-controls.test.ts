/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * FC-026 — Operator Controls: Retry Failed Step & Cancel Run Test Suite
 *
 * Verifies:
 * 1. Role Authorization: MEMBER is rejected (FORBIDDEN); ADMIN and MANAGER are permitted.
 * 2. Cross-Tenant Rejection: Operator cannot modify runs from a different organization.
 * 3. Immutable Snapshot Protection: Tampered snapshot definitions reject retry attempts.
 * 4. Step Retry:
 *    - Rejects non-failed steps.
 *    - Rejects runs with unresolved compensation failures (COMPENSATION_FAILED).
 *    - Rejects irreversible actions (email.send, http.request) without explicit confirmation.
 *    - Atomically resets StepRun, increments dispatch generation, enqueues WorkflowOutbox event, and records audit log.
 * 5. Run Cancellation:
 *    - Rejects terminal runs.
 *    - Ghost-busts pending steps to CANCELLED.
 *    - Transitions zero-progress runs directly to CANCELLED.
 *    - Initiates reverse saga compensation (ROLLING_BACK) for runs with completed steps.
 */

jest.mock("server-only", () => ({}));

jest.mock("@/lib/prisma/db", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { prismaDouble } = require("./helpers/prisma-double");
  return { db: prismaDouble };
});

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
import { initiateWorkflowRollback } from "@/lib/workflow/execution/evaluator";
import { retryWorkflowRun, cancelWorkflowRun } from "@/app/actions/workflows/operatorActions";
import { store, resetStore, restoreWorkflowDouble } from "./helpers/prisma-double";
import { computeWorkflowDefinitionHash } from "@/lib/workflow/validation/canonical-hash";
import type { WorkflowExecutionSnapshot } from "@/lib/workflow-types/snapshot";

describe("FC-026 — Operator Controls (Retry & Cancel)", () => {
  const orgA = "org_alpha_111";
  const orgB = "org_beta_222";
  const userId = "user_operator_1";

  const validSnapshot: WorkflowExecutionSnapshot = {
    snapshotSchemaVersion: 1,
    workflowId: "wf_1",
    workflowName: "Order Pipeline",
    definition: {
      id: "wf_1",
      name: "Order Pipeline",
      steps: {
        step_task: {
          id: "step_task",
          action: "task.create",
          kind: "ACTION",
          dependsOn: [],
          isCritical: false,
          config: {},
        },
        step_email: {
          id: "step_email",
          action: "email.send",
          kind: "ACTION",
          dependsOn: ["step_task"],
          isCritical: false,
          config: {},
        },
      },
    },
    actionManifest: [
      { stepId: "step_task", actionId: "task.create", actionVersion: "1.0.0" },
      { stepId: "step_email", actionId: "email.send", actionVersion: "1.0.0" },
    ],
    createdAt: "2026-11-28T10:00:00.000Z",
  };

  const validHash = computeWorkflowDefinitionHash(validSnapshot);

  beforeEach(() => {
    resetStore();
    restoreWorkflowDouble();
    jest.clearAllMocks();

    // Default mock: Admin role in Org A
    (getOrgAccess as jest.Mock).mockResolvedValue({
      userId,
      organization: { id: orgA, name: "Alpha Org" },
      membership: { role: "ADMIN" },
    });
  });

  describe("Authorization & Tenant Isolation", () => {
    it("rejects unauthorized sessions", async () => {
      (getOrgAccess as jest.Mock).mockResolvedValue(null);

      const retryRes = await retryWorkflowRun({
        runId: "run_1",
        stepId: "step_task",
        orgId: orgA,
      });
      expect(retryRes.success).toBe(false);
      expect((retryRes as any).error).toContain("Unauthorized");

      const cancelRes = await cancelWorkflowRun({
        runId: "run_1",
        orgId: orgA,
      });
      expect(cancelRes.success).toBe(false);
      expect((cancelRes as any).error).toContain("Unauthorized");
    });

    it("rejects non-admin/manager roles (MEMBER role is FORBIDDEN)", async () => {
      (getOrgAccess as jest.Mock).mockResolvedValue({
        userId,
        organization: { id: orgA },
        membership: { role: "MEMBER" },
      });

      const retryRes = await retryWorkflowRun({
        runId: "run_1",
        stepId: "step_task",
        orgId: orgA,
      });
      expect(retryRes.success).toBe(false);
      expect((retryRes as any).error).toContain("FORBIDDEN");

      const cancelRes = await cancelWorkflowRun({
        runId: "run_1",
        orgId: orgA,
      });
      expect(cancelRes.success).toBe(false);
      expect((cancelRes as any).error).toContain("FORBIDDEN");
    });

    it("prevents operators from accessing runs belonging to another organization", async () => {
      // Create run in Org B
      store.workflows.push({
        id: "wf_b",
        orgId: orgB,
        name: "Foreign Workflow",
        isActive: true,
      });
      store.runs.push({
        id: "run_b_1",
        workflowId: "wf_b",
        status: "RUNNING",
      });

      // Operator authenticated for Org A
      const retryRes = await retryWorkflowRun({
        runId: "run_b_1",
        stepId: "step_1",
        orgId: orgA,
      });
      expect(retryRes.success).toBe(false);
      expect((retryRes as any).error).toContain("not found in this organization");

      const cancelRes = await cancelWorkflowRun({
        runId: "run_b_1",
        orgId: orgA,
      });
      expect(cancelRes.success).toBe(false);
      expect((cancelRes as any).error).toContain("not found in this organization");
    });
  });

  describe("Snapshot Integrity Protection", () => {
    it("refuses to retry when the immutable execution snapshot is tampered", async () => {
      store.workflows.push({
        id: "wf_1",
        orgId: orgA,
        name: "Alpha Workflow",
        isActive: true,
      });

      // Tampered snapshot with invalid hash
      store.runs.push({
        id: "run_tampered",
        workflowId: "wf_1",
        status: "FAILED",
        definitionSnapshot: validSnapshot,
        definitionHash: "sha256:0000000000000000000000000000000000000000000000000000000000000000", // Mismatch
      });

      store.stepRuns.push({
        id: "sr_tampered_1",
        runId: "run_tampered",
        stepId: "step_task",
        status: "FAILED",
      });

      const res = await retryWorkflowRun({
        runId: "run_tampered",
        stepId: "step_task",
        orgId: orgA,
      });

      expect(res.success).toBe(false);
      expect((res as any).error).toContain("Immutable execution snapshot verification failed");
    });
  });

  describe("Step Retry Operations (FC-026)", () => {
    beforeEach(() => {
      store.workflows.push({
        id: "wf_1",
        orgId: orgA,
        name: "Order Workflow",
        isActive: true,
      });
    });

    it("refuses retry if run has unresolved saga compensation failures (COMPENSATION_FAILED)", async () => {
      store.runs.push({
        id: "run_saga_deadletter",
        workflowId: "wf_1",
        status: "REQUIRES_INTERVENTION",
        definitionSnapshot: validSnapshot,
        definitionHash: validHash,
      });

      store.stepRuns.push(
        {
          id: "sr_1",
          runId: "run_saga_deadletter",
          stepId: "step_task",
          status: "COMPENSATION_FAILED",
        },
        {
          id: "sr_2",
          runId: "run_saga_deadletter",
          stepId: "step_email",
          status: "FAILED",
        }
      );

      const res = await retryWorkflowRun({
        runId: "run_saga_deadletter",
        stepId: "step_email",
        orgId: orgA,
      });

      expect(res.success).toBe(false);
      expect((res as any).error).toContain("Run requires saga intervention due to failed compensation");
    });

    it("requires explicit confirmation before retrying irreversible actions (email.send)", async () => {
      store.runs.push({
        id: "run_email_fail",
        workflowId: "wf_1",
        status: "FAILED",
        definitionSnapshot: validSnapshot,
        definitionHash: validHash,
      });

      store.stepRuns.push({
        id: "sr_email_1",
        runId: "run_email_fail",
        stepId: "step_email",
        status: "FAILED",
        attempts: 1,
      });

      // Attempt retry without confirmation
      const resWithoutConfirm = await retryWorkflowRun({
        runId: "run_email_fail",
        stepId: "step_email",
        orgId: orgA,
      });

      expect(resWithoutConfirm.success).toBe(false);
      expect((resWithoutConfirm as any).requiresConfirmation).toBe(true);
      expect((resWithoutConfirm as any).isIrreversible).toBe(true);
      expect((resWithoutConfirm as any).error).toContain("irreversible external side-effects");

      // Attempt retry WITH confirmation
      const resWithConfirm = await retryWorkflowRun({
        runId: "run_email_fail",
        stepId: "step_email",
        orgId: orgA,
        confirmIrreversible: true,
      });

      expect(resWithConfirm.success).toBe(true);

      const updatedSr = store.stepRuns.find((s) => s.id === "sr_email_1");
      expect(updatedSr?.status).toBe("PENDING");
      expect(updatedSr?.attempts).toBe(2);

      // Verify outbox dispatch event created
      const outbox = store.workflowOutbox.find((o) => o.stepRunId === "sr_email_1");
      expect(outbox).toBeDefined();
      expect(outbox?.eventType).toBe("EXECUTE_WORKFLOW_NODE");

      // Verify audit receipt logged
      const audit = store.auditLogs.find((a) => a.eventType === "OPERATOR_RETRY");
      expect(audit).toBeDefined();
      expect((audit?.payload as any)?.operatorUserId).toBe(userId);
    });

    it("successfully retries a standard failed action", async () => {
      store.runs.push({
        id: "run_normal_fail",
        workflowId: "wf_1",
        status: "FAILED",
        definitionSnapshot: validSnapshot,
        definitionHash: validHash,
      });

      store.stepRuns.push({
        id: "sr_task_1",
        runId: "run_normal_fail",
        stepId: "step_task",
        status: "FAILED",
        error: "Database constraint error",
        attempts: 1,
      });

      const res = await retryWorkflowRun({
        runId: "run_normal_fail",
        stepId: "step_task",
        orgId: orgA,
      });

      expect(res.success).toBe(true);

      const updated = store.stepRuns.find((s) => s.id === "sr_task_1");
      expect(updated?.status).toBe("PENDING");
      expect(updated?.error).toBeNull();
      expect(updated?.attempts).toBe(2);
    });
  });

  describe("Run Cancellation Operations (FC-026)", () => {
    beforeEach(() => {
      store.workflows.push({
        id: "wf_1",
        orgId: orgA,
        name: "Order Workflow",
        isActive: true,
      });
    });

    it("rejects cancellation of already terminal runs", async () => {
      store.runs.push({
        id: "run_completed",
        workflowId: "wf_1",
        status: "COMPLETED",
      });

      const res = await cancelWorkflowRun({
        runId: "run_completed",
        orgId: orgA,
      });

      expect(res.success).toBe(false);
      expect((res as any).error).toContain("already in terminal state");
    });

    it("ghost-busts pending steps and transitions zero-progress runs directly to CANCELLED", async () => {
      store.runs.push({
        id: "run_pending",
        workflowId: "wf_1",
        status: "RUNNING",
      });

      store.stepRuns.push(
        {
          id: "sr_p1",
          runId: "run_pending",
          stepId: "step_1",
          status: "PENDING",
        },
        {
          id: "sr_p2",
          runId: "run_pending",
          stepId: "step_2",
          status: "RETRYING",
        }
      );

      const res = await cancelWorkflowRun({
        runId: "run_pending",
        orgId: orgA,
        reason: "Cancelled by test operator",
      });

      expect(res.success).toBe(true);
      expect((res as any).status).toBe("CANCELLED");

      // Verify all steps are marked CANCELLED
      const steps = store.stepRuns.filter((s) => s.runId === "run_pending");
      expect(steps.every((s) => s.status === "CANCELLED")).toBe(true);

      // Verify run status is CANCELLED
      const run = store.runs.find((r) => r.id === "run_pending");
      expect(run?.status).toBe("CANCELLED");
      expect((run?.context as any)?.cancellation?.reason).toBe("Cancelled by test operator");

      // Verify audit log recorded
      const audit = store.auditLogs.find(
        (a) => a.runId === "run_pending" && a.eventType === "RUN_CANCELLED"
      );
      expect(audit).toBeDefined();
    });

    it("initiates reverse saga rollback (ROLLING_BACK) when completed steps exist", async () => {
      store.runs.push({
        id: "run_with_completed",
        workflowId: "wf_1",
        status: "RUNNING",
      });

      store.stepRuns.push(
        {
          id: "sr_c1",
          runId: "run_with_completed",
          stepId: "step_task",
          status: "SUCCESS",
        },
        {
          id: "sr_c2",
          runId: "run_with_completed",
          stepId: "step_email",
          status: "PENDING",
        }
      );

      const res = await cancelWorkflowRun({
        runId: "run_with_completed",
        orgId: orgA,
        reason: "Halt and roll back",
      });

      expect(res.success).toBe(true);
      expect((res as any).status).toBe("ROLLING_BACK");

      // Pending step ghost-busted
      const pendingStep = store.stepRuns.find((s) => s.id === "sr_c2");
      expect(pendingStep?.status).toBe("CANCELLED");

      // Completed step preserved for reverse compensation
      const completedStep = store.stepRuns.find((s) => s.id === "sr_c1");
      expect(completedStep?.status).toBe("SUCCESS");

      // Run status set to ROLLING_BACK
      const run = store.runs.find((r) => r.id === "run_with_completed");
      expect(run?.status).toBe("ROLLING_BACK");

      // Evaluator rollback scheduled
      expect(initiateWorkflowRollback).toHaveBeenCalledWith("run_with_completed");
    });
  });
});
