/**
 * scripts/outbox-worker.ts
 *
 * Standalone Production Outbox Sweeper Daemon.
 *
 * Designed for persistent/containerized deployments (Docker, VM, ECS, Kubernetes)
 * to run alongside or independently of the Next.js application server.
 *
 * Guarantees:
 * 1. Continuously sweeps DomainEventOutbox, WorkflowOutbox, and AgentOutbox.
 * 2. Concurrency-safe via token-fenced leases (FOR UPDATE SKIP LOCKED).
 * 3. Handles graceful shutdown (SIGINT/SIGTERM).
 * 4. Resilient to database network disconnects with exponential backoff.
 */

import "dotenv/config";
import { processDomainEventOutbox } from "../src/lib/workflow/execution/event-dispatcher";
import { dispatchWorkflowOutboxBatch } from "../src/lib/workflow/execution/outbox";
import { dispatchOutboxBatch as dispatchAgentOutboxBatch } from "../src/lib/ai/agent/outbox";

const POLL_INTERVAL_MS = Number.parseInt(
  process.env.OUTBOX_POLL_INTERVAL_MS || "5000",
  10,
);
const BATCH_SIZE = Number.parseInt(
  process.env.OUTBOX_BATCH_SIZE || "50",
  10,
);

let isShuttingDown = false;

async function runSweepTick(): Promise<void> {
  // 1. Sweep Domain Event Outbox (task.created, project.created -> workflow ignitions)
  try {
    const domainResult = await processDomainEventOutbox(BATCH_SIZE);
    if (domainResult.processed > 0) {
      console.log(
        `[OUTBOX_WORKER] Domain outbox sweep: processed=${domainResult.processed}, success=${domainResult.successCount}, failure=${domainResult.failureCount}`,
      );
    }
  } catch (err) {
    console.error("[OUTBOX_WORKER] Error sweeping DomainEventOutbox:", err);
  }

  // 2. Sweep Workflow Outbox (EXECUTE_WORKFLOW_NODE -> QStash node dispatches)
  try {
    const wfSummary = await dispatchWorkflowOutboxBatch({
      limit: BATCH_SIZE,
    });
    if (wfSummary.claimed > 0) {
      console.log(
        `[OUTBOX_WORKER] Workflow outbox sweep: claimed=${wfSummary.claimed}, published=${wfSummary.published}, failed=${wfSummary.failed}, deadLettered=${wfSummary.deadLettered}`,
      );
    }
  } catch (err) {
    console.error("[OUTBOX_WORKER] Error sweeping WorkflowOutbox:", err);
  }

  // 3. Sweep Agent Outbox (AGENT_LOOP_REQUESTED, AGENT_TOOL_EXECUTION_REQUESTED)
  try {
    const agentResult = await dispatchAgentOutboxBatch(BATCH_SIZE);
    if (agentResult.claimed > 0) {
      console.log(
        `[OUTBOX_WORKER] Agent outbox sweep: claimed=${agentResult.claimed}, published=${agentResult.published}, failed=${agentResult.failed}`,
      );
    }
  } catch (err) {
    console.error("[OUTBOX_WORKER] Error sweeping AgentOutbox:", err);
  }
}

async function startWorker(): Promise<void> {
  console.log(
    `[OUTBOX_WORKER] Starting production outbox daemon (interval: ${POLL_INTERVAL_MS}ms, batchSize: ${BATCH_SIZE})...`,
  );

  while (!isShuttingDown) {
    const startTime = Date.now();
    try {
      await runSweepTick();
    } catch (unexpectedErr) {
      console.error("[OUTBOX_WORKER] Unexpected error in worker loop:", unexpectedErr);
    }

    const elapsed = Date.now() - startTime;
    const waitTime = Math.max(100, POLL_INTERVAL_MS - elapsed);

    if (!isShuttingDown) {
      await new Promise((resolve) => setTimeout(resolve, waitTime));
    }
  }

  console.log("[OUTBOX_WORKER] Worker shutdown complete.");
  process.exit(0);
}

function handleShutdown(signal: string) {
  if (isShuttingDown) return;
  console.log(`\n[OUTBOX_WORKER] Received ${signal}. Shutting down gracefully...`);
  isShuttingDown = true;
}

process.on("SIGINT", () => handleShutdown("SIGINT"));
process.on("SIGTERM", () => handleShutdown("SIGTERM"));

startWorker().catch((err) => {
  console.error("[OUTBOX_WORKER] Fatal startup error:", err);
  process.exit(1);
});
