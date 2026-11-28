// src/tests/agent/m7-session-concurrency.realdb.test.ts
//
// Level E3 Real PostgreSQL Execution Suite for Milestone M7 (Unified AI Agent Experience).
// Verifies agent session creation, message persistence, outbox event generation,
// multi-turn continuation, and safe transactional deletion against real PostgreSQL.

jest.mock("server-only", () => ({}));

import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, AgentSessionStatus } from "@prisma/client";
import { db } from "@/lib/prisma/db";
import { startAgentSession, continueAgentSession } from "@/lib/ai/agent/orchestrator";
import { deleteAgentSessionForUser, listAgentSessionsForUser } from "@/lib/ai/agent/session-service";

jest.setTimeout(120_000);

const TAG = `m7_e3_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const ORG_A = `${TAG}_org_a`;
const ORG_B = `${TAG}_org_b`;
const USER_ALICE = `${TAG}_alice`;
const USER_BOB = `${TAG}_bob`;

describe("M7 E3 Real PostgreSQL Verification: Agent Session Lifecycle & Safety", () => {
  let pool2: Pool;
  let db2: PrismaClient;

  beforeAll(async () => {
    // Independent connection pool and client
    pool2 = new Pool({
      connectionString: `${process.env.DATABASE_URL}`,
      max: 5,
      connectionTimeoutMillis: 10_000,
    });
    const adapter2 = new PrismaPg(pool2);
    db2 = new PrismaClient({ adapter: adapter2 });

    // Seed test users
    await db.user.createMany({
      data: [
        { id: USER_ALICE, email: `${TAG}_alice@example.com`, name: "Alice M7 Test" },
        { id: USER_BOB, email: `${TAG}_bob@example.com`, name: "Bob M7 Test" },
      ],
    });

    // Seed test organizations
    await db.organization.createMany({
      data: [
        { id: ORG_A, name: "M7 Test Org Alpha", slug: `${TAG}-alpha` },
        { id: ORG_B, name: "M7 Test Org Beta", slug: `${TAG}-beta` },
      ],
    });

    // Seed memberships
    await db.membership.createMany({
      data: [
        { orgId: ORG_A, userId: USER_ALICE, role: "ADMIN" },
        { orgId: ORG_B, userId: USER_BOB, role: "ADMIN" },
      ],
    });
  });

  afterAll(async () => {
    try {
      const sessions = await db.agentSession.findMany({
        where: { orgId: { in: [ORG_A, ORG_B] } },
        select: { id: true },
      });
      const sessionIds = sessions.map((s) => s.id);

      // Clean up agent outbox events
      if (sessionIds.length > 0) {
        await db.agentOutboxEvent.deleteMany({
          where: { sessionId: { in: sessionIds } },
        });
      }

      // Clean up sessions
      await db.agentSession.deleteMany({
        where: { orgId: { in: [ORG_A, ORG_B] } },
      });

      // Clean up memberships
      await db.membership.deleteMany({
        where: { orgId: { in: [ORG_A, ORG_B] } },
      });

      // Clean up orgs
      await db.organization.deleteMany({
        where: { id: { in: [ORG_A, ORG_B] } },
      });

      // Clean up users
      await db.user.deleteMany({
        where: { id: { in: [USER_ALICE, USER_BOB] } },
      });

      await pool2.end();
    } catch (cleanupErr) {
      console.error("[M7 E3 CLEANUP ERROR]", cleanupErr);
    }
  });

  it("atomically creates an agent session, initial message, and outbox event in PostgreSQL", async () => {
    const session = await startAgentSession({
      orgId: ORG_A,
      userId: USER_ALICE,
      initialMessage: { role: "user", content: "List all pending tasks for Org A" },
    });

    expect(session.id).toBeDefined();
    expect(session.orgId).toBe(ORG_A);
    expect(session.userId).toBe(USER_ALICE);
    expect(session.status).toBe(AgentSessionStatus.RUNNING);

    // Verify independently via db2
    const persistedSession = await db2.agentSession.findUnique({
      where: { id: session.id },
      include: { messages: true },
    });

    expect(persistedSession).not.toBeNull();
    expect(persistedSession?.status).toBe(AgentSessionStatus.RUNNING);
    expect(persistedSession?.messages).toHaveLength(1);
    expect(persistedSession?.messages[0].step).toBe(0);

    const outboxEvent = await db2.agentOutboxEvent.findFirst({
      where: { sessionId: session.id, eventType: "AGENT_LOOP_REQUESTED" },
    });
    expect(outboxEvent).not.toBeNull();
    expect(outboxEvent?.status).toBe("PENDING");
  });

  it("strictly isolates session listings between users and organizations in real DB", async () => {
    const aliceSessions = await listAgentSessionsForUser({
      orgId: ORG_A,
      userId: USER_ALICE,
    });
    expect(aliceSessions.length).toBeGreaterThanOrEqual(1);

    // Bob in Org B cannot see Alice's sessions
    const bobSessions = await listAgentSessionsForUser({
      orgId: ORG_B,
      userId: USER_BOB,
    });
    expect(bobSessions).toHaveLength(0);

    // Alice querying Org B gets nothing
    const crossOrgSessions = await listAgentSessionsForUser({
      orgId: ORG_B,
      userId: USER_ALICE,
    });
    expect(crossOrgSessions).toHaveLength(0);
  });

  it("handles multi-turn conversation continuation with durable outbox event", async () => {
    const session = await startAgentSession({
      orgId: ORG_A,
      userId: USER_ALICE,
      initialMessage: { role: "user", content: "Turn 1 request" },
    });

    // Simulate completion of turn 1
    await db2.agentSession.update({
      where: { id: session.id },
      data: {
        status: AgentSessionStatus.COMPLETED,
        currentStep: 1,
        finalResponse: "Turn 1 answer",
      },
    });

    // Continue turn 2
    const resumed = await continueAgentSession({
      sessionId: session.id,
      orgId: ORG_A,
      userId: USER_ALICE,
      message: { role: "user", content: "Turn 2 follow-up query" },
    });

    expect(resumed.status).toBe(AgentSessionStatus.RUNNING);

    const messages = await db2.agentMessage.findMany({
      where: { sessionId: session.id },
      orderBy: { step: "asc" },
    });
    expect(messages).toHaveLength(2);

    const turn2Outbox = await db2.agentOutboxEvent.findFirst({
      where: {
        sessionId: session.id,
        eventType: "AGENT_LOOP_REQUESTED",
        idempotencyKey: `AGENT_LOOP_REQUESTED:${session.id}:step:1`,
      },
    });
    expect(turn2Outbox).not.toBeNull();
  });

  it("safely enforces deletion policies in real PostgreSQL", async () => {
    const session = await startAgentSession({
      orgId: ORG_A,
      userId: USER_ALICE,
      initialMessage: { role: "user", content: "Session to test deletion" },
    });

    // 1. Cannot delete while RUNNING
    const delRunning = await deleteAgentSessionForUser({
      sessionId: session.id,
      orgId: ORG_A,
      userId: USER_ALICE,
    });
    expect(delRunning.ok).toBe(false);
    expect(delRunning.code).toBe("ACTIVE_SESSION");

    // 2. Cannot delete while WAITING_CONFIRMATION
    await db2.agentSession.update({
      where: { id: session.id },
      data: { status: AgentSessionStatus.WAITING_CONFIRMATION },
    });
    const delWaiting = await deleteAgentSessionForUser({
      sessionId: session.id,
      orgId: ORG_A,
      userId: USER_ALICE,
    });
    expect(delWaiting.ok).toBe(false);
    expect(delWaiting.code).toBe("ACTIVE_SESSION");

    // 3. Unauthorized user cannot delete session
    const delBob = await deleteAgentSessionForUser({
      sessionId: session.id,
      orgId: ORG_A,
      userId: USER_BOB,
    });
    expect(delBob.ok).toBe(false);
    expect(delBob.code).toBe("NOT_FOUND");

    // 4. Inactive session deletion cascades cleanly
    await db2.agentSession.update({
      where: { id: session.id },
      data: { status: AgentSessionStatus.COMPLETED },
    });

    const delSuccess = await deleteAgentSessionForUser({
      sessionId: session.id,
      orgId: ORG_A,
      userId: USER_ALICE,
    });
    expect(delSuccess.ok).toBe(true);

    const checkSession = await db2.agentSession.findUnique({
      where: { id: session.id },
    });
    expect(checkSession).toBeNull();

    const checkOutbox = await db2.agentOutboxEvent.findMany({
      where: { sessionId: session.id },
    });
    expect(checkOutbox).toHaveLength(0);
  });
});
