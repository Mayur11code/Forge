# Dev-Log: FC-031 — Organization Execution & Security Audit Log Viewer

**Date:** 2026-11-28  
**Milestone:** M8 — Files, Search, Notifications & Audit Experience  
**Assignment:** FC-031  
**Protocol:** UPPR Rev 4.1  
**Status:** COMPLETE (E1, E2, E3, Browser E2E Verified)

---

## 1. Objective & Scope

Deliver an immutable, organization-scoped execution and security audit viewer at `/org/[orgId]/audit`.

The system unifies workflow execution logs (`ExecutionAuditLog`), saga compensation records, operator controls, and standalone security incidents (`SecurityAuditEvent`), enforcing strict multi-tenant boundary isolation, recursive secret redaction, deterministic pagination, and honest attribution.

---

## 2. Implementation Deliverables

### A. Additive Schema Migration (`forge/prisma/schema.prisma` & `20261128145450_m8_audit_notifications`)
- Created additive model `SecurityAuditEvent`:
  - Fields: `id`, `orgId`, `actorUserId`, `eventType`, `entityType`, `entityId`, `status`, `message`, `metadata`, `createdAt`.
  - Relations: Scoped directly to `Organization` and optional `User` (actor).
  - Indexes: `[orgId, createdAt]`, `[orgId, eventType]`, `[orgId, status]`.
- Retained existing `ExecutionAuditLog` untouched for workflow run and step logs, avoiding fake workflow records.

### B. Read-Model Aggregation Service (`forge/src/lib/audit/service.ts`)
- Implemented `getOrganizationAuditLogs({ orgId, actor, eventCategory, status, page, pageSize })`:
  - Tenant boundary: Queries `ExecutionAuditLog` via `run.workflow.orgId = orgId` and `SecurityAuditEvent` via `orgId = orgId`.
  - Honest Attribution: Maps known `actorUserId` or `payload.operatorUserId` to actual member names; falls back honestly to `"System / workflow"`.
  - Deterministic Ordering: Merges records in-memory and sorts deterministically by primary key `timestamp DESC` with secondary tie-breaker `id ASC`.
  - Bounded Pagination: Enforces 15 entries per page with total count and page calculation.
  - Secret Redaction: Implemented `redactAuditMetadata(metadata)` recursively scanning keys (`password`, `secret`, `token`, `key`, `credential`, `auth`, `authorization`) and redacting sensitive values with `"[REDACTED]"`.

### C. Server Action Authorization (`forge/src/app/actions/audit/getAuditLogs.ts`)
- Uses `getOrgAccess(orgId)` to strictly authorize the caller before querying. Rejects non-members and cross-tenant callers with an explicit error.

### D. Production Audit Log Viewer (`forge/src/features/audit/components/AuditLogTable.tsx` & `page.tsx`)
- Replaced the placeholder page at `src/app/org/[orgId]/audit/page.tsx` with a responsive, high-density audit log viewer.
- Provides interactive filters:
  - Actor search input.
  - Event category filter (`Workflow Execution`, `Saga Compensation`, `Operator Control`, `Security Event`).
  - Outcome status filter (`Success`, `Failed`, `Compensated`, `Security Blocked`, `Retrying`, `Pending`).
- Renders color-coded status badges, structured metadata inspection modal, and deterministic pagination controls.

---

## 3. Verification & Evidence (UPPR Rev 4.1)

### Level E1 — Static Type Safety & Build
- `npx tsc --noEmit`: 0 errors.
- ESLint: 0 warnings, 0 errors in `src/features/audit/` and `src/lib/audit/`.

### Level E2 — Unit & Component Tests
- `forge/src/tests/audit/fc031-audit-logs.test.ts` (5 tests passing):
  - Multi-tenant query isolation: Org A cannot view Org B execution or security records.
  - Recursive secret redaction across nested objects and arrays.
  - Unified merging of workflow execution logs and security audit events.
  - Honest attribution mapping and system fallback.
  - Status and category filtering.
- `forge/src/tests/audit/fc031-audit-table.test.tsx` (5 tests passing):
  - Renders table with category and status filter dropdowns.
  - Renders audit records with formatted timestamps and status badges.
  - Filters records when category dropdown selection changes.
  - Opens redacted payload modal on "Payload" button click.
  - Renders honest attribution (`System / workflow`).

### Level E3 — Real PostgreSQL Integration & Tenant Isolation
- `forge/src/tests/audit/fc031-audit-isolation.realdb.test.ts` (3 tests passing):
  - Strict tenant boundary isolation: Org A query returns zero records from Org B in real database.
  - Complete read-model aggregation combining `ExecutionAuditLog` and `SecurityAuditEvent`.
  - Secret redaction persistence verifying nested tokens are scrubbed in query output.

### Browser E2E — Playwright Automated Acceptance
- `forge/src/tests/e2e/m8-journeys.spec.ts` (`PW-M8-01`):
  - Navigates to `/org/[orgId]/audit`, verifies header and tenant badge.
  - Validates table records (`SSRF_BLOCKED`, `SECURITY_BLOCKED`, `COMPENSATION_COMPLETED`, `STEP_COMPLETED`).
  - Tests dynamic category filtering to `SECURITY_EVENT`.
  - Opens payload inspection modal, confirms redaction notice.
  - Executes cross-tenant attack against foreign org slug, verifying `404 Not Found` response.
