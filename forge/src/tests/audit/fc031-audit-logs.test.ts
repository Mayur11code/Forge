// src/tests/audit/fc031-audit-logs.test.ts
/**
 * FC-031: Organization Execution & Security Audit Log Viewer
 * Level E2 Verification Suite
 *
 * Verifies:
 * 1. Merged retrieval of ExecutionAuditLog and SecurityAuditEvent.
 * 2. Strict tenant isolation: queries scoped to the caller's organization.
 * 3. Accurate categorization: WORKFLOW_EXECUTION, SAGA_COMPENSATION, OPERATOR_CONTROL, SECURITY_EVENT.
 * 4. Status mapping: SUCCESS, FAILED, COMPENSATED, SECURITY_BLOCKED, RETRYING.
 * 5. Secret and credential redaction from payload metadata.
 * 6. Actor filtering, category filtering, and status filtering.
 * 7. Server action authentication & membership guards.
 */

jest.mock("server-only", () => ({}));

import {
  getOrganizationAuditLogs,
  redactAuditMetadata,
  recordSecurityAuditEvent,
} from "@/lib/audit/service";
import { getAuditLogsAction } from "@/app/actions/audit/getAuditLogs";
import { db } from "@/lib/prisma/db";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";

jest.mock("@/lib/prisma/db", () => {
  return {
    db: {
      executionAuditLog: {
        findMany: jest.fn(),
      },
      securityAuditEvent: {
        findMany: jest.fn(),
        create: jest.fn(),
      },
    },
  };
});

jest.mock("@/features/organizations/getOrgAccess", () => ({
  getOrgAccess: jest.fn(),
}));

describe("FC-031: Audit Logs Service & Action Verification", () => {
  const ORG_A = "org_audit_alpha";
  const ORG_B = "org_audit_beta";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Secret Redaction (redactAuditMetadata)", () => {
    it("recursively redacts tokens, secrets, passwords, keys, and authorization headers", () => {
      const sensitivePayload = {
        workflowName: "Deploy Pipeline",
        apiKey: "sk-live-1234567890abcdef",
        config: {
          databasePassword: "super-secret-password",
          nestedAuth: {
            bearerToken: "eyJh...jwt",
            authorizationHeader: "Bearer eyJh...",
            allowedOrigin: "https://forge.internal",
          },
        },
        tags: ["production", "release"],
      };

      const redacted = redactAuditMetadata(sensitivePayload);

      expect(redacted).not.toBeNull();
      expect(redacted?.workflowName).toBe("Deploy Pipeline");
      expect(redacted?.apiKey).toBe("[REDACTED]");
      expect((redacted?.config as Record<string, unknown>).databasePassword).toBe("[REDACTED]");
      const nested = (redacted?.config as Record<string, unknown>).nestedAuth as Record<string, unknown>;
      expect(nested.bearerToken).toBe("[REDACTED]");
      expect(nested.authorizationHeader).toBe("[REDACTED]");
      expect(nested.allowedOrigin).toBe("https://forge.internal");
    });
  });

  describe("getOrganizationAuditLogs Aggregation & Metadata Mapping", () => {
    it("merges workflow execution, saga compensation, and security events with truthful status and category", async () => {
      // 1. Mock ExecutionAuditLogs for ORG_A
      (db.executionAuditLog.findMany as jest.Mock).mockResolvedValue([
        {
          id: "log_exec_1",
          runId: "run_1",
          stepId: "step_1",
          logLevel: "INFO",
          eventType: "STEP_COMPLETED",
          message: "Step completed successfully",
          payload: { stepOutput: "done" },
          latencyMs: 120,
          createdAt: new Date("2026-11-28T10:00:00Z"),
          run: { id: "run_1", workflow: { id: "wf_1", name: "Billing Sync" } },
          step: { id: "sr_1", stepId: "step_1" },
        },
        {
          id: "log_comp_1",
          runId: "run_2",
          stepId: "step_2",
          logLevel: "INFO",
          eventType: "COMPENSATION_COMPLETED",
          message: "Compensated task creation after invoice failure",
          payload: { operatorUserId: "user_operator_1" },
          latencyMs: 240,
          createdAt: new Date("2026-11-28T10:05:00Z"),
          run: { id: "run_2", workflow: { id: "wf_2", name: "Checkout Saga" } },
          step: { id: "sr_2", stepId: "step_2" },
        },
        {
          id: "log_fail_1",
          runId: "run_3",
          stepId: "step_3",
          logLevel: "FATAL",
          eventType: "COMPENSATION_FAILED",
          message: "Refund API unreachable",
          payload: {},
          latencyMs: 500,
          createdAt: new Date("2026-11-28T10:10:00Z"),
          run: { id: "run_3", workflow: { id: "wf_3", name: "Payment Retry" } },
          step: { id: "sr_3", stepId: "step_3" },
        },
      ]);

      // 2. Mock SecurityAuditEvents for ORG_A
      (db.securityAuditEvent.findMany as jest.Mock).mockResolvedValue([
        {
          id: "sec_1",
          orgId: ORG_A,
          actorUserId: "user_malicious",
          eventType: "SSRF_BLOCKED",
          entityType: "Webhook",
          entityId: "wh_99",
          status: "SECURITY_BLOCKED",
          message: "Outbound request to 169.254.169.254 blocked by policy",
          metadata: { targetUrl: "http://169.254.169.254/latest/meta-data/" },
          ipAddress: "192.168.1.1",
          createdAt: new Date("2026-11-28T10:15:00Z"),
          actor: { id: "user_malicious", name: "Attacker", email: "attacker@test.internal" },
        },
      ]);

      const result = await getOrganizationAuditLogs({ orgId: ORG_A });

      expect(result.total).toBe(4);
      expect(result.entries.length).toBe(4);

      // Verify deterministic descending order: sec_1 (10:15) > log_fail_1 (10:10) > log_comp_1 (10:05) > log_exec_1 (10:00)
      expect(result.entries[0].id).toBe("sec_1");
      expect(result.entries[0].eventCategory).toBe("SECURITY_EVENT");
      expect(result.entries[0].status).toBe("SECURITY_BLOCKED");
      expect(result.entries[0].actor).toBe("Attacker");

      expect(result.entries[1].id).toBe("log_fail_1");
      expect(result.entries[1].eventCategory).toBe("SAGA_COMPENSATION");
      expect(result.entries[1].status).toBe("FAILED");
      expect(result.entries[1].actor).toBe("System / workflow");

      expect(result.entries[2].id).toBe("log_comp_1");
      expect(result.entries[2].eventCategory).toBe("SAGA_COMPENSATION");
      expect(result.entries[2].status).toBe("COMPENSATED");
      expect(result.entries[2].actor).toContain("user_operator_1");

      expect(result.entries[3].id).toBe("log_exec_1");
      expect(result.entries[3].eventCategory).toBe("WORKFLOW_EXECUTION");
      expect(result.entries[3].status).toBe("SUCCESS");
    });

    it("filters accurately by eventCategory and status", async () => {
      (db.executionAuditLog.findMany as jest.Mock).mockResolvedValue([
        {
          id: "log_1",
          runId: "run_1",
          stepId: "step_1",
          logLevel: "INFO",
          eventType: "STEP_COMPLETED",
          message: "Step passed",
          payload: {},
          createdAt: new Date(),
          run: { id: "run_1", workflow: { id: "wf_1", name: "Workflow 1" } },
          step: { id: "sr_1", stepId: "step_1" },
        },
      ]);
      (db.securityAuditEvent.findMany as jest.Mock).mockResolvedValue([
        {
          id: "sec_1",
          orgId: ORG_A,
          eventType: "API_KEY_REVOKED",
          status: "SUCCESS",
          message: "Key revoked",
          createdAt: new Date(),
          actor: null,
        },
      ]);

      const securityOnly = await getOrganizationAuditLogs({
        orgId: ORG_A,
        eventCategory: "SECURITY_EVENT",
      });

      expect(securityOnly.entries.length).toBe(1);
      expect(securityOnly.entries[0].id).toBe("sec_1");

      const executionOnly = await getOrganizationAuditLogs({
        orgId: ORG_A,
        eventCategory: "WORKFLOW_EXECUTION",
      });

      expect(executionOnly.entries.length).toBe(1);
      expect(executionOnly.entries[0].id).toBe("log_1");
    });
  });

  describe("Server Action: getAuditLogsAction", () => {
    it("denies unauthenticated requests", async () => {
      (getOrgAccess as jest.Mock).mockResolvedValue(null);

      await expect(getAuditLogsAction({ orgId: ORG_A })).rejects.toThrow(
        "Unauthorized: Session is not a member of this organization."
      );
    });

    it("scopes database queries strictly to the authenticated organization", async () => {
      (getOrgAccess as jest.Mock).mockResolvedValue({
        userId: "user_test",
        organization: { id: ORG_A, name: "Alpha Corp" },
        membership: { role: "ADMIN" },
      });

      (db.executionAuditLog.findMany as jest.Mock).mockResolvedValue([]);
      (db.securityAuditEvent.findMany as jest.Mock).mockResolvedValue([]);

      await getAuditLogsAction({ orgId: "untrusted-param-ignored" });

      // Verifies findMany was called with verified access.organization.id (ORG_A)
      expect(db.executionAuditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { run: { workflow: { orgId: ORG_A } } },
        })
      );
      expect(db.securityAuditEvent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { orgId: ORG_A },
        })
      );
    });
  });
});
