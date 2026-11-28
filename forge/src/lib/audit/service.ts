// src/lib/audit/service.ts
/**
 * FC-031: Organizational Execution & Security Audit Log Service
 *
 * Provides authoritative read-model aggregation, tenant isolation, and secret redaction
 * for Workflow Execution logs, Saga Compensations, Operator Controls, and Security Audit events.
 */

import { db } from "@/lib/prisma/db";
import { Prisma } from "@prisma/client";

export type AuditEventCategory =
  | "WORKFLOW_EXECUTION"
  | "SAGA_COMPENSATION"
  | "OPERATOR_CONTROL"
  | "SECURITY_EVENT"
  | "SYSTEM";

export type AuditEventStatus =
  | "SUCCESS"
  | "FAILED"
  | "COMPENSATED"
  | "SECURITY_BLOCKED"
  | "PENDING"
  | "RETRYING";

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actorUserId?: string | null;
  eventCategory: AuditEventCategory;
  eventType: string;
  entityType?: string | null;
  entityId?: string | null;
  status: AuditEventStatus;
  message: string;
  metadata?: Record<string, unknown> | null;
}

export interface GetAuditLogsParams {
  orgId: string;
  actor?: string;
  eventCategory?: AuditEventCategory;
  status?: AuditEventStatus;
  page?: number;
  pageSize?: number;
}

export interface GetAuditLogsResult {
  entries: AuditLogEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const SENSITIVE_KEY_PATTERN = /(token|secret|password|key|auth|cookie|credential|bearer|authorization)/i;

/**
 * Deeply redacts sensitive keys and credentials from audit metadata payloads.
 */
export function redactAuditMetadata(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;

  function redactRecursive(obj: unknown): unknown {
    if (obj === null || obj === undefined) return obj;
    if (typeof obj !== "object") return obj;

    if (Array.isArray(obj)) {
      return obj.map(redactRecursive);
    }

    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (typeof v === "object" && v !== null) {
        cleaned[k] = redactRecursive(v);
      } else if (SENSITIVE_KEY_PATTERN.test(k)) {
        cleaned[k] = "[REDACTED]";
      } else {
        cleaned[k] = v;
      }
    }
    return cleaned;
  }

  return redactRecursive(value) as Record<string, unknown>;
}

/**
 * Derives event category and status from ExecutionAuditLog eventType and payload.
 */
function deriveExecutionAuditMetadata(eventType: string, message: string, logLevel: string): {
  category: AuditEventCategory;
  status: AuditEventStatus;
} {
  const upperType = eventType.toUpperCase();
  const lowerMsg = message.toLowerCase();

  if (lowerMsg.includes("security policy violation") || lowerMsg.includes("ssrf") || upperType.includes("SECURITY")) {
    return { category: "SECURITY_EVENT", status: "SECURITY_BLOCKED" };
  }

  if (upperType.startsWith("COMPENSATION_")) {
    if (upperType === "COMPENSATION_COMPLETED") return { category: "SAGA_COMPENSATION", status: "COMPENSATED" };
    if (upperType === "COMPENSATION_FAILED") return { category: "SAGA_COMPENSATION", status: "FAILED" };
    if (upperType === "COMPENSATION_RETRYING") return { category: "SAGA_COMPENSATION", status: "RETRYING" };
    return { category: "SAGA_COMPENSATION", status: "PENDING" };
  }

  if (upperType.startsWith("OPERATOR_")) {
    return { category: "OPERATOR_CONTROL", status: "SUCCESS" };
  }

  if (upperType === "STEP_COMPLETED" || upperType === "STEP_SUCCESS") {
    return { category: "WORKFLOW_EXECUTION", status: "SUCCESS" };
  }

  if (upperType === "STEP_FAILED") {
    return { category: "WORKFLOW_EXECUTION", status: "FAILED" };
  }

  if (upperType === "STEP_RETRYING") {
    return { category: "WORKFLOW_EXECUTION", status: "RETRYING" };
  }

  if (logLevel === "ERROR" || logLevel === "FATAL") {
    return { category: "WORKFLOW_EXECUTION", status: "FAILED" };
  }

  return { category: "WORKFLOW_EXECUTION", status: "PENDING" };
}

/**
 * Authoritatively retrieves merged, tenant-isolated audit logs for an organization.
 */
export async function getOrganizationAuditLogs(params: GetAuditLogsParams): Promise<GetAuditLogsResult> {
  const { orgId, actor, eventCategory, status, page = 1, pageSize = 25 } = params;
  const boundedPage = Math.max(1, page);
  const boundedPageSize = Math.min(100, Math.max(1, pageSize));

  // 1. Fetch ExecutionAuditLogs strictly scoped through run -> workflow -> orgId
  const executionLogs = await db.executionAuditLog.findMany({
    where: {
      run: {
        workflow: {
          orgId,
        },
      },
    },
    include: {
      run: {
        select: {
          id: true,
          workflow: { select: { id: true, name: true } },
        },
      },
      step: {
        select: {
          id: true,
          stepId: true,
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 500, // Read model working set
  });

  // 2. Fetch SecurityAuditEvents strictly scoped to orgId
  const securityEvents = await db.securityAuditEvent.findMany({
    where: { orgId },
    include: {
      actor: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 500,
  });

  // 3. Map ExecutionAuditLog entries to unified AuditLogEntry shape
  const unifiedEntries: AuditLogEntry[] = [];

  for (const log of executionLogs) {
    const { category, status: derivedStatus } = deriveExecutionAuditMetadata(
      log.eventType,
      log.message,
      log.logLevel
    );

    const payloadObj = (log.payload as Record<string, unknown>) ?? {};
    let actorLabel = "System / workflow";
    let actorUserId: string | null = null;

    if (payloadObj.operatorUserId && typeof payloadObj.operatorUserId === "string") {
      actorLabel = `Operator: ${payloadObj.operatorUserId}`;
      actorUserId = payloadObj.operatorUserId;
    } else if (payloadObj.userId && typeof payloadObj.userId === "string") {
      actorLabel = `User: ${payloadObj.userId}`;
      actorUserId = payloadObj.userId;
    }

    unifiedEntries.push({
      id: log.id,
      timestamp: log.createdAt.toISOString(),
      actor: actorLabel,
      actorUserId,
      eventCategory: category,
      eventType: log.eventType,
      entityType: "WorkflowRun",
      entityId: log.runId,
      status: derivedStatus,
      message: log.message,
      metadata: redactAuditMetadata(log.payload),
    });
  }

  // 4. Map SecurityAuditEvent entries
  for (const sec of securityEvents) {
    const actorLabel =
      sec.actor?.name ||
      sec.actor?.email ||
      (sec.actorUserId ? `User: ${sec.actorUserId}` : "Security Boundary");

    unifiedEntries.push({
      id: sec.id,
      timestamp: sec.createdAt.toISOString(),
      actor: actorLabel,
      actorUserId: sec.actorUserId,
      eventCategory: "SECURITY_EVENT",
      eventType: sec.eventType,
      entityType: sec.entityType,
      entityId: sec.entityId,
      status: (sec.status as AuditEventStatus) || "SECURITY_BLOCKED",
      message: sec.message,
      metadata: redactAuditMetadata(sec.metadata),
    });
  }

  // 5. Deterministic sorting: newest first, secondary tie-breaker by id
  unifiedEntries.sort((a, b) => {
    const timeDiff = new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    if (timeDiff !== 0) return timeDiff;
    return b.id.localeCompare(a.id);
  });

  // 6. In-memory filtering across the merged dataset
  let filtered = unifiedEntries;

  if (actor && actor.trim()) {
    const query = actor.toLowerCase().trim();
    filtered = filtered.filter((e) => e.actor.toLowerCase().includes(query));
  }

  if (eventCategory) {
    filtered = filtered.filter((e) => e.eventCategory === eventCategory);
  }

  if (status) {
    filtered = filtered.filter((e) => e.status === status);
  }

  // 7. Bounded pagination
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / boundedPageSize));
  const offset = (boundedPage - 1) * boundedPageSize;
  const paginatedEntries = filtered.slice(offset, offset + boundedPageSize);

  return {
    entries: paginatedEntries,
    total,
    page: boundedPage,
    pageSize: boundedPageSize,
    totalPages,
  };
}

/**
 * Records a first-class security audit event.
 */
export async function recordSecurityAuditEvent(input: {
  orgId: string;
  actorUserId?: string | null;
  eventType: string;
  entityType?: string;
  entityId?: string;
  status?: "SECURITY_BLOCKED" | "FAILED" | "SUCCESS";
  message: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  tx?: Prisma.TransactionClient;
}) {
  const client = input.tx ?? db;
  return client.securityAuditEvent.create({
    data: {
      orgId: input.orgId,
      actorUserId: input.actorUserId ?? null,
      eventType: input.eventType,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      status: input.status ?? "SECURITY_BLOCKED",
      message: input.message,
      metadata: (input.metadata as Prisma.InputJsonValue) ?? undefined,
      ipAddress: input.ipAddress ?? null,
    },
  });
}
