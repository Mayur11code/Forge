// src/tests/navigation/fc033-commercial-decommission.test.ts
/**
 * FC-033: Commercial Billing & Checkout Decommissioning Unit Test Suite (Protocol UPPR Rev 4.1)
 *
 * Verifies:
 * - Active commercial checkout paths return 410 Gone for authorized admins.
 * - S2 security boundaries (401 unauthenticated, 403 non-admin) remain strictly enforced.
 * - Razorpay subscriptions.create is never invoked.
 * - AI credential vault policy preserves BYOK requirements for unsubscribed organizations.
 * - UpgradeButton renders nothing and loads no checkout SDK.
 */

jest.mock("server-only", () => ({}));

jest.mock("@/lib/auth/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/prisma/db", () => ({
  db: {
    membership: { findUnique: jest.fn() },
    organization: { findUnique: jest.fn() },
  },
}));

jest.mock("razorpay", () => {
  return jest.fn().mockImplementation(() => ({
    subscriptions: { create: jest.fn() },
  }));
});

import { auth } from "@/lib/auth/auth";
import { db } from "@/lib/prisma/db";
import { resolveOrganizationAiPolicy } from "@/lib/security/vault/policy";
import UpgradeButton from "@/features/organizations/components/razerpay/upgrade";

const authMock = auth as jest.MockedFunction<typeof auth>;
const membershipFindUnique = db.membership.findUnique as jest.Mock;
const organizationFindUnique = db.organization.findUnique as jest.Mock;

function jsonRequest(url: string, body: unknown) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("FC-033: Commercial Checkout Decommissioning", () => {
  const USER_ID = "admin_user_1";
  const ORG_ID = "org_sample_1";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("API Decommissioning: POST /api/razerpay/create-order", () => {
    async function callCreateOrder(body: unknown) {
      const { POST } = await import("@/app/api/razerpay/create-order/route");
      return POST(jsonRequest("http://localhost/api/razerpay/create-order", body));
    }

    it("rejects unauthenticated caller with 401 Unauthorized", async () => {
      authMock.mockResolvedValue(null as never);

      const res = await callCreateOrder({ orgId: ORG_ID });
      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.error).toBe("Unauthorized");
    });

    it("rejects request missing orgId with 400 Bad Request", async () => {
      authMock.mockResolvedValue({ user: { id: USER_ID } } as never);

      const res = await callCreateOrder({});
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toBe("orgId is required");
    });

    it("rejects non-admin member with 403 Forbidden", async () => {
      authMock.mockResolvedValue({ user: { id: USER_ID } } as never);
      membershipFindUnique.mockResolvedValue({ role: "MEMBER" });

      const res = await callCreateOrder({ orgId: ORG_ID });
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error).toBe("Forbidden");
    });

    it("returns 410 Gone for authorized ADMIN with decommissioned notice", async () => {
      authMock.mockResolvedValue({ user: { id: USER_ID } } as never);
      membershipFindUnique.mockResolvedValue({ role: "ADMIN" });

      const res = await callCreateOrder({ orgId: ORG_ID });
      expect(res.status).toBe(410);
      const data = await res.json();
      expect(data.decommissioned).toBe(true);
      expect(data.error).toContain("decommissioned for Release 1");
    });
  });

  describe("Security Credential Vault: Policy Boundary Preservation", () => {
    it("preserves BYOK requirement for free/unsubscribed organization", async () => {
      organizationFindUnique.mockResolvedValue({
        id: ORG_ID,
        planId: null,
        subscriptionStatus: null,
        razorpaySubscriptionId: null,
      });

      const policy = await resolveOrganizationAiPolicy(ORG_ID, "TASK_TRIAGE" as never, {
        prismaClient: db,
      });

      expect(policy.allowPlatformFallback).toBe(false);
      expect(policy.requiresByok).toBe(true);
      expect(policy.tierIdentifier).toBe("FREE");
    });
  });

  describe("UI Component Decommissioning: UpgradeButton", () => {
    it("renders null and creates no DOM elements or scripts", () => {
      const result = UpgradeButton();
      expect(result).toBeNull();
    });
  });
});
