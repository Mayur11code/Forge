// src/tests/events/domain-outbox.realdb.test.ts
//
// Real PostgreSQL Acceptance Test for Domain Event Outbox (CDC).
// Verifies transactional event emission, atomic CAS lease claiming,
// fencing token verification, lease reclamation, and retry dead-letter parking.

jest.setTimeout(120_000);

import { db } from "@/lib/prisma/db";
import crypto from "crypto";

const TAG = `cdc_outbox_${Date.now().toString(36)}_${Math.random()
  .toString(36)
  .slice(2, 8)}`;

const ORG_ID = `${TAG}_org`;

describe("Real PostgreSQL Domain Event Outbox Lifecycle Suite", () => {
  beforeAll(async () => {
    await db.organization.create({
      data: {
        id: ORG_ID,
        slug: `${TAG}_slug`,
        name: `${TAG} CDC Org`,
      },
    });
  });

  afterAll(async () => {
    try {
      await db.workflowTriggerDispatch.deleteMany({
        where: { orgId: ORG_ID },
      });
      await db.domainEventOutbox.deleteMany({
        where: { orgId: ORG_ID },
      });
      await db.project.deleteMany({
        where: { orgId: ORG_ID },
      });
      await db.organization.deleteMany({
        where: { id: ORG_ID },
      });

      const leftover = await db.domainEventOutbox.count({
        where: { orgId: ORG_ID },
      });
      expect(leftover).toBe(0);
    } catch (err) {
      console.error("[TEARDOWN ERROR] domain-outbox.realdb:", err);
    }
  });

  it("atomically inserts task and DomainEventOutbox event in a single PostgreSQL transaction", async () => {
    const project = await db.project.create({
      data: {
        name: "CDC Test Project",
        orgId: ORG_ID,
      },
    });

    const eventId = `evt_${TAG}_01`;
    const taskId = `task_${TAG}_01`;

    // Transactional atomicity: Task + Outbox event commit together
    const [task, outboxEvent] = await db.$transaction([
      db.task.create({
        data: {
          id: taskId,
          title: "Transactional CDC Task",
          projectId: project.id,
          originType: "USER",
        },
      }),
      db.domainEventOutbox.create({
        data: {
          eventId,
          orgId: ORG_ID,
          eventType: "task.created",
          entityType: "TASK",
          entityId: taskId,
          payload: {
            taskId,
            projectId: project.id,
            title: "Transactional CDC Task",
            orgId: ORG_ID,
          },
          status: "PENDING",
          workflowEligible: true,
          attempts: 0,
          maxAttempts: 5,
        },
      }),
    ]);

    expect(task.id).toBe(taskId);
    expect(outboxEvent.eventId).toBe(eventId);
    expect(outboxEvent.status).toBe("PENDING");
    expect(outboxEvent.workflowEligible).toBe(true);

    // Verify presence in PostgreSQL
    const persisted = await db.domainEventOutbox.findUnique({
      where: { eventId },
    });
    expect(persisted).not.toBeNull();
    expect(persisted?.status).toBe("PENDING");
  });

  it("enforces unique eventId constraint in PostgreSQL to prevent duplicate events", async () => {
    const duplicateEventId = `evt_dup_${TAG}`;

    await db.domainEventOutbox.create({
      data: {
        eventId: duplicateEventId,
        orgId: ORG_ID,
        eventType: "task.created",
        entityType: "TASK",
        entityId: "task_1",
        payload: { sample: true },
        status: "PENDING",
      },
    });

    // Second insertion with identical eventId must fail with unique constraint violation
    await expect(
      db.domainEventOutbox.create({
        data: {
          eventId: duplicateEventId,
          orgId: ORG_ID,
          eventType: "task.updated",
          entityType: "TASK",
          entityId: "task_2",
          payload: { sample: false },
          status: "PENDING",
        },
      }),
    ).rejects.toThrow();
  });

  it("atomically claims pending outbox batch using lease token and expiration timestamp", async () => {
    const claimEventId = `evt_claim_${TAG}`;
    await db.domainEventOutbox.create({
      data: {
        eventId: claimEventId,
        orgId: ORG_ID,
        eventType: "task.updated",
        entityType: "TASK",
        entityId: "task_claim",
        payload: { status: "IN_PROGRESS" },
        status: "PENDING",
      },
    });

    const workerToken = crypto.randomUUID();
    const leaseDurationMs = 30_000;
    const leaseExpiresAt = new Date(Date.now() + leaseDurationMs);

    // Atomic CAS claim: transition from PENDING to PROCESSING
    const claimResult = await db.domainEventOutbox.updateMany({
      where: {
        eventId: claimEventId,
        status: "PENDING",
      },
      data: {
        status: "PROCESSING",
        leaseToken: workerToken,
        leaseExpiresAt,
        attempts: { increment: 1 },
      },
    });

    expect(claimResult.count).toBe(1);

    const claimedRow = await db.domainEventOutbox.findUniqueOrThrow({
      where: { eventId: claimEventId },
    });
    expect(claimedRow.status).toBe("PROCESSING");
    expect(claimedRow.leaseToken).toBe(workerToken);
    expect(claimedRow.attempts).toBe(1);

    // Second worker attempting to claim identical record gets 0 rows
    const secondClaim = await db.domainEventOutbox.updateMany({
      where: {
        eventId: claimEventId,
        status: "PENDING",
      },
      data: {
        status: "PROCESSING",
        leaseToken: "worker_stale",
        leaseExpiresAt,
      },
    });
    expect(secondClaim.count).toBe(0);
  });

  it("fences completion by lease token: stale worker completion is rejected", async () => {
    const fencedEventId = `evt_fenced_${TAG}`;
    const initialWorkerToken = "token_worker_alpha";
    const replacementWorkerToken = "token_worker_beta";

    await db.domainEventOutbox.create({
      data: {
        eventId: fencedEventId,
        orgId: ORG_ID,
        eventType: "task.completed",
        entityType: "TASK",
        entityId: "task_fenced",
        payload: { done: true },
        status: "PROCESSING",
        leaseToken: replacementWorkerToken, // Beta currently holds lease
        leaseExpiresAt: new Date(Date.now() + 60_000),
      },
    });

    // Stale worker Alpha attempts to complete processing with outdated token
    const staleCompletion = await db.domainEventOutbox.updateMany({
      where: {
        eventId: fencedEventId,
        status: "PROCESSING",
        leaseToken: initialWorkerToken, // Does not match Beta
      },
      data: {
        status: "PROCESSED",
        processedAt: new Date(),
      },
    });

    expect(staleCompletion.count).toBe(0); // Fenced!

    // Legitimate worker Beta completes with matching token
    const validCompletion = await db.domainEventOutbox.updateMany({
      where: {
        eventId: fencedEventId,
        status: "PROCESSING",
        leaseToken: replacementWorkerToken,
      },
      data: {
        status: "PROCESSED",
        processedAt: new Date(),
      },
    });

    expect(validCompletion.count).toBe(1);

    const finalized = await db.domainEventOutbox.findUniqueOrThrow({
      where: { eventId: fencedEventId },
    });
    expect(finalized.status).toBe("PROCESSED");
  });

  it("reclaims expired PROCESSING lease and transitions to DEAD_LETTER after maxAttempts", async () => {
    const expiredEventId = `evt_expired_${TAG}`;

    // Create event whose lease expired in the past with attempts = 4 of 5
    await db.domainEventOutbox.create({
      data: {
        eventId: expiredEventId,
        orgId: ORG_ID,
        eventType: "task.created",
        entityType: "TASK",
        entityId: "task_exp",
        payload: { recovery: true },
        status: "PROCESSING",
        leaseToken: "dead_worker",
        leaseExpiresAt: new Date(Date.now() - 10_000), // Expired 10s ago
        attempts: 4,
        maxAttempts: 5,
      },
    });

    const newWorkerToken = crypto.randomUUID();
    const now = new Date();

    // Lease reclamation query: matches PROCESSING rows with expired leaseExpiresAt
    const reclaimResult = await db.domainEventOutbox.updateMany({
      where: {
        eventId: expiredEventId,
        status: "PROCESSING",
        leaseExpiresAt: { lt: now },
      },
      data: {
        leaseToken: newWorkerToken,
        leaseExpiresAt: new Date(Date.now() + 30_000),
        attempts: { increment: 1 }, // Reaches 5 (maxAttempts)
      },
    });

    expect(reclaimResult.count).toBe(1);

    const reclaimedRow = await db.domainEventOutbox.findUniqueOrThrow({
      where: { eventId: expiredEventId },
    });
    expect(reclaimedRow.leaseToken).toBe(newWorkerToken);
    expect(reclaimedRow.attempts).toBe(5);

    // Processing fails on attempt 5 -> transition to DEAD_LETTER
    const dlqResult = await db.domainEventOutbox.updateMany({
      where: {
        eventId: expiredEventId,
        status: "PROCESSING",
        leaseToken: newWorkerToken,
        attempts: { gte: reclaimedRow.maxAttempts },
      },
      data: {
        status: "DEAD_LETTER",
        lastError: "Delivery failure: retry limit exhausted",
      },
    });

    expect(dlqResult.count).toBe(1);

    const deadLettered = await db.domainEventOutbox.findUniqueOrThrow({
      where: { eventId: expiredEventId },
    });
    expect(deadLettered.status).toBe("DEAD_LETTER");
    expect(deadLettered.lastError).toContain("retry limit exhausted");
  });
});
