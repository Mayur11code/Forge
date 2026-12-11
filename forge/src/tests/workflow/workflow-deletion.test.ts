// src/tests/workflow/workflow-deletion.test.ts
//
// Tenant scope and behavior of workflow deletion actions:
// - deleteWorkflowAction
// - deleteMultipleWorkflowsAction

jest.mock("server-only", () => ({}));

jest.mock("@/lib/prisma/db", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { prismaDouble } = require("./helpers/prisma-double");
  return { db: prismaDouble };
});

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));

jest.mock("@/features/organizations/getOrgAccess", () => ({
  getOrgAccess: jest.fn(),
}));

import { revalidatePath } from "next/cache";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import {
  deleteWorkflowAction,
  deleteMultipleWorkflowsAction,
} from "@/app/actions/workflows/workflow";
import {
  resetStore,
  restoreWorkflowDouble,
  store,
} from "./helpers/prisma-double";

const ORG_A_SLUG = "org-alpha";
const ORG_A_ID = "org_a";
const ORG_B_SLUG = "org-beta";
const ORG_B_ID = "org_b";

describe("Workflow Deletion Actions", () => {
  beforeEach(() => {
    resetStore();
    restoreWorkflowDouble();
    jest.clearAllMocks();

    (getOrgAccess as jest.Mock).mockImplementation(async (slug: string) => {
      if (slug === ORG_A_SLUG) {
        return {
          user: { id: "user_a" },
          membership: { role: "ADMIN" },
          organization: { id: ORG_A_ID, slug: ORG_A_SLUG, name: "Alpha Org" },
        };
      }
      if (slug === ORG_B_SLUG) {
        return {
          user: { id: "user_b" },
          membership: { role: "ADMIN" },
          organization: { id: ORG_B_ID, slug: ORG_B_SLUG, name: "Beta Org" },
        };
      }
      return null;
    });
  });

  describe("deleteWorkflowAction", () => {
    it("rejects unauthenticated or unauthorized caller", async () => {
      const res = await deleteWorkflowAction("unknown-org", "wf_1");
      expect(res).toEqual({ success: false, error: "Unauthorized" });
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it("refuses to delete a workflow belonging to another organization", async () => {
      // Create workflow in Org B
      store.workflows.push({
        id: "wf_b_1",
        orgId: ORG_B_ID,
        name: "Secret Org B Workflow",
        isActive: true,
        publishedVersionId: "wfv_b_1",
      });

      // User from Org A tries to delete it
      const res = await deleteWorkflowAction(ORG_A_SLUG, "wf_b_1");
      expect(res).toEqual({
        success: false,
        error: "Workflow not found in this organization.",
      });

      // Ensure it was NOT deleted
      expect(store.workflows.find((w) => w.id === "wf_b_1")).toBeDefined();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it("successfully deletes an authorized workflow and revalidates cache", async () => {
      // Create workflow in Org A
      store.workflows.push({
        id: "wf_a_1",
        orgId: ORG_A_ID,
        name: "Alpha Daily Tasks",
        isActive: false,
        publishedVersionId: "wfv_a_1",
      });

      const res = await deleteWorkflowAction(ORG_A_SLUG, "wf_a_1");
      expect(res).toEqual({
        success: true,
        workflowId: "wf_a_1",
      });

      // Assert row was removed from store
      expect(store.workflows.find((w) => w.id === "wf_a_1")).toBeUndefined();
      expect(revalidatePath).toHaveBeenCalledWith(`/org/${ORG_A_SLUG}/workflows`);
    });
  });

  describe("deleteMultipleWorkflowsAction", () => {
    it("rejects unauthorized caller", async () => {
      const res = await deleteMultipleWorkflowsAction("unknown-org", ["wf_1"]);
      expect(res).toEqual({ success: false, error: "Unauthorized" });
    });

    it("rejects empty workflow IDs array", async () => {
      const res = await deleteMultipleWorkflowsAction(ORG_A_SLUG, []);
      expect(res).toEqual({
        success: false,
        error: "No workflows specified for deletion.",
      });
    });

    it("only deletes workflows belonging to caller tenant and ignores foreign workflows", async () => {
      // Two workflows for Org A, one for Org B
      store.workflows.push(
        {
          id: "wf_a_1",
          orgId: ORG_A_ID,
          name: "Alpha 1",
          publishedVersionId: null,
        },
        {
          id: "wf_a_2",
          orgId: ORG_A_ID,
          name: "Alpha 2",
          publishedVersionId: "wfv_2",
        },
        {
          id: "wf_b_1",
          orgId: ORG_B_ID,
          name: "Beta 1",
          publishedVersionId: null,
        }
      );

      // Org A user requests deleting all three
      const res = await deleteMultipleWorkflowsAction(ORG_A_SLUG, [
        "wf_a_1",
        "wf_a_2",
        "wf_b_1",
      ]);

      expect(res.success).toBe(true);
      expect(res.deletedCount).toBe(2);
      expect(res.deletedIds).toEqual(["wf_a_1", "wf_a_2"]);

      // Org A workflows are deleted; Org B workflow remains intact
      expect(store.workflows.find((w) => w.id === "wf_a_1")).toBeUndefined();
      expect(store.workflows.find((w) => w.id === "wf_a_2")).toBeUndefined();
      expect(store.workflows.find((w) => w.id === "wf_b_1")).toBeDefined();

      expect(revalidatePath).toHaveBeenCalledWith(`/org/${ORG_A_SLUG}/workflows`);
    });
  });
});
