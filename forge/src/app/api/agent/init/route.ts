import { z } from "zod";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { startAgentSession } from "@/lib/ai/agent/orchestrator";
import {
  checkRateLimit,
  createRateLimitResponse,
  RATE_LIMIT_POLICIES,
} from "@/lib/security/rate-limit";

const requestSchema = z.object({
  orgSlug: z.string().min(1),
  message: z.string().trim().min(1).max(5000),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const parsed = requestSchema.safeParse(body);

    if (!parsed.success) {
      return Response.json(
        {
          error: "Invalid request body",
          issues: parsed.error.flatten(),
        },
        {
          status: 400,
        },
      );
    }

    const { orgSlug, message } = parsed.data;

    /*
     * Browser supplied orgSlug is NOT authorization.
     * getOrgAccess validates:
     * - authenticated user
     * - membership
     * - returns trusted organization id
     */
    const orgAccess = await getOrgAccess(orgSlug);

    if (!orgAccess) {
      return Response.json(
        {
          error: "Forbidden",
        },
        {
          status: 403,
        },
      );
    }

    // AI Admission Control (Token Bucket)
    // Consumes exactly one admission token per new agent workflow session.
    // Internal loop steps and QStash worker redeliveries do not touch this route.
    const rateLimitResult = await checkRateLimit({
      policy: RATE_LIMIT_POLICIES.AI_ADMISSION_AGENT_INIT,
      userId: orgAccess.userId,
      orgId: orgAccess.organization.id,
    });

    if (!rateLimitResult.allowed) {
      return createRateLimitResponse(rateLimitResult);
    }

    const session = await startAgentSession({
      orgId: orgAccess.organization.id,
      userId: orgAccess.userId,
      initialMessage: {
        role: "user",
        content: message,
      },
    });

    // In test environment, do not trigger background un-awaited dispatches that collide with unit tests
    if (process.env.NODE_ENV !== "test") {
      // 1. Dispatch outbox events to QStash topic ("events")
      import("@/lib/ai/agent/outbox").then(({ dispatchOutboxBatch }) => {
        dispatchOutboxBatch(10).catch((err) => {
          console.warn("[AGENT INIT] Outbox dispatch warning:", err);
        });
      });

      // 2. Immediate in-process trigger so the user gets real-time execution without waiting for queue latency
      import("@/app/api/worker/agent-loop/al").then(({ handleAgentLoop }) => {
        handleAgentLoop({
          event: {
            data: {
              orgId: orgAccess.organization.id,
              sessionId: session.id,
              expectedStep: 0,
            },
          },
        }).catch((err) => {
          console.warn("[AGENT INIT] In-process agent loop trigger error:", err);
        });
      });
    }

    return Response.json(
      {
        sessionId: session.id,
        status: session.status,
      },
      {
        status: 202,
        headers: rateLimitResult.headers,
      },
    );
  } catch (error) {
    console.error("[AGENT INIT]", error);

    return Response.json(
      {
        error: "Internal Server Error",
      },
      {
        status: 500,
      },
    );
  }
}
