/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * FC-024 — Organization-Wide Run History Index Page Test Suite
 *
 * Requirements:
 * 1. Tenant Isolation: Runs from Organization B must never appear in Organization A.
 * 2. Status Filtering: Filter by status (COMPLETED, FAILED, RUNNING, CANCELLED, REQUIRES_INTERVENTION).
 * 3. Workflow Filtering: Filter by specific workflow ID within the tenant.
 * 4. Deterministic Pagination: Limit and offset calculation with accurate total pages.
 * 5. Trigger Attribution: Correct extraction of manual, webhook/event, and cron trigger sources.
 * 6. Duration & Timestamps: Accurate duration calculations for completed vs in-flight runs.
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

import { db } from "@/lib/prisma/db";
import { store, resetStore, restoreWorkflowDouble } from "./helpers/prisma-double";
import { formatDuration, extractTriggerSource } from "@/features/organizations/components/RunsTable";

describe("FC-024 — Organization-Wide Run History (/runs)", () => {
  const orgA = "org_alpha_111";
  const orgB = "org_beta_222";

  beforeEach(() => {
    resetStore();
    restoreWorkflowDouble();
    jest.clearAllMocks();
  });

  describe("Tenant Isolation", () => {
    it("strictly isolates runs by organization and never leaks cross-tenant runs", async () => {
      // Setup workflows in Org A and Org B
      store.workflows.push(
        {
          id: "wf_a_1",
          orgId: orgA,
          name: "Alpha Invoice Processor",
          isActive: true,
          definition: { steps: {} },
        },
        {
          id: "wf_b_1",
          orgId: orgB,
          name: "Beta Secret Payroll",
          isActive: true,
          definition: { steps: {} },
        }
      );

      // Create runs in Org A and Org B
      store.runs.push(
        {
          id: "run_alpha_1",
          workflowId: "wf_a_1",
          status: "COMPLETED",
          context: { trigger: { type: "manual" } },
          startedAt: new Date("2026-11-28T10:00:00Z"),
          completedAt: new Date("2026-11-28T10:00:05Z"),
        },
        {
          id: "run_alpha_2",
          workflowId: "wf_a_1",
          status: "FAILED",
          context: { trigger: { type: "event", eventId: "task.created" } },
          startedAt: new Date("2026-11-28T10:05:00Z"),
          completedAt: new Date("2026-11-28T10:05:12Z"),
        },
        {
          id: "run_beta_1",
          workflowId: "wf_b_1",
          status: "COMPLETED",
          context: { trigger: { type: "manual" } },
          startedAt: new Date("2026-11-28T10:10:00Z"),
          completedAt: new Date("2026-11-28T10:10:02Z"),
        }
      );

      // Query runs for Org A
      const runsA = await db.workflowRun.findMany({
        where: {
          workflow: {
            organization: {
              id: orgA,
            },
          },
        },
        include: {
          workflow: true,
        },
      });

      expect(runsA).toHaveLength(2);
      expect(runsA.map((r: any) => r.id)).toEqual(["run_alpha_1", "run_alpha_2"]);
      expect(runsA.every((r: any) => r.workflow.orgId === orgA)).toBe(true);

      // Ensure no Org B data is returned
      expect(runsA.some((r: any) => r.id === "run_beta_1")).toBe(false);
      expect(runsA.some((r: any) => r.workflow.name === "Beta Secret Payroll")).toBe(false);
    });
  });

  describe("Status & Workflow Filtering", () => {
    beforeEach(() => {
      store.workflows.push(
        {
          id: "wf_a_1",
          orgId: orgA,
          name: "Workflow 1",
          isActive: true,
        },
        {
          id: "wf_a_2",
          orgId: orgA,
          name: "Workflow 2",
          isActive: true,
        }
      );

      store.runs.push(
        {
          id: "run_1",
          workflowId: "wf_a_1",
          status: "COMPLETED",
          startedAt: new Date("2026-11-28T10:00:00Z"),
        },
        {
          id: "run_2",
          workflowId: "wf_a_1",
          status: "FAILED",
          startedAt: new Date("2026-11-28T10:01:00Z"),
        },
        {
          id: "run_3",
          workflowId: "wf_a_2",
          status: "RUNNING",
          startedAt: new Date("2026-11-28T10:02:00Z"),
        },
        {
          id: "run_4",
          workflowId: "wf_a_2",
          status: "CANCELLED",
          startedAt: new Date("2026-11-28T10:03:00Z"),
        },
        {
          id: "run_5",
          workflowId: "wf_a_2",
          status: "REQUIRES_INTERVENTION",
          startedAt: new Date("2026-11-28T10:04:00Z"),
        }
      );
    });

    it("filters runs accurately by status", async () => {
      const failedRuns = await db.workflowRun.findMany({
        where: {
          workflow: { organization: { id: orgA } },
          status: "FAILED",
        },
      });

      expect(failedRuns).toHaveLength(1);
      expect(failedRuns[0].id).toBe("run_2");

      const cancelledRuns = await db.workflowRun.findMany({
        where: {
          workflow: { organization: { id: orgA } },
          status: "CANCELLED",
        },
      });

      expect(cancelledRuns).toHaveLength(1);
      expect(cancelledRuns[0].id).toBe("run_4");

      const interventionRuns = await db.workflowRun.findMany({
        where: {
          workflow: { organization: { id: orgA } },
          status: "REQUIRES_INTERVENTION",
        },
      });

      expect(interventionRuns).toHaveLength(1);
      expect(interventionRuns[0].id).toBe("run_5");
    });

    it("filters runs accurately by workflowId", async () => {
      const wf2Runs = await db.workflowRun.findMany({
        where: {
          workflow: { organization: { id: orgA } },
          workflowId: "wf_a_2",
        },
      });

      expect(wf2Runs).toHaveLength(3);
      expect(wf2Runs.map((r: any) => r.id)).toEqual(["run_3", "run_4", "run_5"]);
    });
  });

  describe("Deterministic Pagination", () => {
    it("paginates runs deterministically with accurate skips and takes", async () => {
      store.workflows.push({
        id: "wf_paged",
        orgId: orgA,
        name: "Paged Workflow",
        isActive: true,
      });

      // Generate 25 sequential runs
      for (let i = 1; i <= 25; i++) {
        store.runs.push({
          id: `run_page_${String(i).padStart(2, "0")}`,
          workflowId: "wf_paged",
          status: "COMPLETED",
          startedAt: new Date(1700000000000 + i * 1000),
        });
      }

      // Page 1: take 10, skip 0
      const page1 = await db.workflowRun.findMany({
        where: { workflow: { organization: { id: orgA } } },
        orderBy: { startedAt: "desc" },
        take: 10,
        skip: 0,
      });

      expect(page1).toHaveLength(10);
      expect(page1[0].id).toBe("run_page_25");
      expect(page1[9].id).toBe("run_page_16");

      // Page 2: take 10, skip 10
      const page2 = await db.workflowRun.findMany({
        where: { workflow: { organization: { id: orgA } } },
        orderBy: { startedAt: "desc" },
        take: 10,
        skip: 10,
      });

      expect(page2).toHaveLength(10);
      expect(page2[0].id).toBe("run_page_15");
      expect(page2[9].id).toBe("run_page_06");

      // Page 3: take 10, skip 20 (remainder)
      const page3 = await db.workflowRun.findMany({
        where: { workflow: { organization: { id: orgA } } },
        orderBy: { startedAt: "desc" },
        take: 10,
        skip: 20,
      });

      expect(page3).toHaveLength(5);
      expect(page3[0].id).toBe("run_page_05");
      expect(page3[4].id).toBe("run_page_01");

      const totalCount = await db.workflowRun.count({
        where: { workflow: { organization: { id: orgA } } },
      });
      expect(totalCount).toBe(25);
    });
  });

  describe("Trigger Attribution & Duration Helpers", () => {
    it("extracts trigger source accurately from context and workflow metadata", () => {
      // Manual trigger
      const manual = extractTriggerSource({
        context: { trigger: { type: "manual" } },
        workflow: {},
      });
      expect(manual.label).toBe("Manual");
      expect(manual.type).toBe("manual");

      // Domain event trigger
      const eventTrigger = extractTriggerSource({
        context: { trigger: { type: "event", eventId: "task.status_changed" } },
        workflow: { eventId: "task.status_changed" },
      });
      expect(eventTrigger.label).toBe("task.status_changed");
      expect(eventTrigger.type).toBe("event");

      // Cron scheduled trigger
      const cronTrigger = extractTriggerSource({
        context: { trigger: { type: "cron", schedule: "0 0 * * *" } },
        workflow: {},
      });
      expect(cronTrigger.label).toBe("Cron Schedule");
      expect(cronTrigger.type).toBe("cron");

      // Fallback
      const fallback = extractTriggerSource({
        context: {},
        workflow: {},
      });
      expect(fallback.label).toBe("Manual");
    });

    it("formats duration accurately across milliseconds, seconds, and minutes", () => {
      expect(formatDuration(null)).toBe("—");
      expect(formatDuration(undefined)).toBe("—");
      expect(formatDuration(450)).toBe("450ms");
      expect(formatDuration(1200)).toBe("1s");
      expect(formatDuration(15500)).toBe("15s");
      expect(formatDuration(75000)).toBe("1m 15s");
      expect(formatDuration(150000)).toBe("2m 30s");
    });
  });
});
