# FORGE M8 — PHASE 0 GAP AUDIT & ARCHITECTURE REBASELINE

**Milestone:** M8 — Files, Search, Notifications & Audit Experience  
**Protocol:** UPPR Rev 4.1  
**Audit Date:** 2026-11-28  
**Repository Working Tree Root:** `C:\Users\Mayur\Desktop\Forge\Forge` (`forge/` application root)  
**Baseline Git Branch:** `feat/m1-identity-and-latenight-landing`  
**Baseline Git SHA:** `40a23ee89b4aae8a8a50abb714b5c0fd7b4a4f6b`  
**Milestone Entry Condition:** M7 Owner-Accepted (local repo authoritative baseline: M0–M7 completed & verified; M7 owner acceptance pending/untracked changes present)  
**Execution Mode:** Evidence-driven, phased, non-destructive, strictly preserving all existing work.

---

## 1. Executive Summary & Working-Tree Baseline

This audit establishes the pre-implementation state of the Forge codebase for Milestone M8, covering assignments:
- **FC-030:** Attachment Deletion UX with Asynchronous Vector Tombstoning.
- **FC-031:** Organization Execution Audit Log Viewer (`/audit`).
- **FC-032:** In-App Notification Feed & Delivery Preferences.

### 1.1 Working-Tree Status
A read-only inspection of the local working tree confirms:
- **Branch:** `feat/m1-identity-and-latenight-landing` (tracking `origin/feat/m1-identity-and-latenight-landing`).
- **Pre-existing changes:** Uncommitted modifications and untracked files representing completed Milestone M6 and M7 work:
  - Modified: `forge/docs/product/PRODUCT_COMPLETION_TRACKER.md`, `forge/prisma/schema.prisma`, `forge/src/app/org/[orgId]/ai/page.tsx`, `forge/src/app/org/[orgId]/runs/[runId]/page.tsx`, `forge/src/features/organizations/components/Sidebar.tsx`, `forge/src/features/organizations/components/workflow/WorkflowLiveViewer.tsx`, `forge/src/features/organizations/components/workflow/WorkflowRunDashboard.tsx`, `forge/src/lib/ai/agent/loop-runner.ts`, `forge/src/lib/ai/agent/orchestrator.ts`, `forge/src/lib/ai/agent/prompts/system-prompt.ts`, `forge/src/lib/ai/agent/session-service.ts`, `forge/src/lib/workflow/execution/evaluator.ts`, `forge/src/tests/workflow/helpers/prisma-double.ts`.
  - Untracked: M6 and M7 audit logs, dev logs, migrations (`20261128180000_m6_workflow_run_cancellation`), `/runs` index page, `/ai` components, step inspector drawer, operator controls, and test suites.
- **Working Tree Rule:** Strictly non-destructive. No working tree files will be reset, cleaned, or discarded. Pre-existing changes are preserved intact.

### 1.2 Test Baseline Status
A baseline run of Jest (`npm test`) across the whole repository revealed:
- **Total test suites:** 153 total suites.
- **Passing suites:** 150 passed.
- **Failing suites (pre-existing baseline issues):** 3 failed:
  1. `src/tests/agent/workflow-proposal-panel.test.tsx`: Jest ESM parse failure on `react-markdown` imported in the newly mounted M7 `UnifiedChatWorkspace.tsx`.
  2. `src/tests/agent/transaction-timeout.test.ts`: Missing shared transaction timeout options guard in `session-service.ts`.
  3. `src/tests/agent/no-second-retry-controller.test.ts`: Word `attempt` found in M7 `services/context-retrieval.ts`.
- **Total individual tests:** 2,218 passed, 2 failed.
- **M8 Strategy:** These 3 pre-existing failures are isolated to M7 agent tests and will not be conflated with M8 regressions. All M8 additions will have dedicated, isolated test suites that run 100% green.

### 1.3 Database Target Identification
Inspection of environment configuration and connection strings confirms:
- **Target Host:** `ep-muddy-water-ah607io6-pooler.c-3.us-east-1.aws.neon.tech` (`neondb`).
- **Database Engine:** Neon Serverless PostgreSQL.
- **Safety Directive:** Under no circumstances will `prisma migrate reset`, destructive `db push --force-reset`, or destructive SQL migrations be executed. Only forward-only, additive migrations will be applied.

---

## 2. FC-030: Attachment Deletion UX with Asynchronous Vector Tombstoning Audit

### 2.1 Current Implementation Inventory
1. **Server-side deletion service:** `src/lib/deletion/service.ts` (`deleteAttachmentTransactionally`).
2. **Server action:** `src/app/actions/Tasks/attachments.ts` (`removeAttachment`).
3. **Outbox handler:** `src/lib/deletion/outbox.ts` (`recordDomainDeletionIntent`, `dispatchDomainOutboxBatch`).
4. **Worker consumer:** `src/app/api/worker/embedding-worker/domain-cleanup.ts` (`domainCleanupWorkerHandler`).
5. **Vector Tombstoning:** `src/lib/vector/generation-state.ts` (`tombstoneEntityHead`).
6. **Vector Retrieval Filter:** `src/lib/vector/retreiver.ts` (verifies `head.isTombstone`, `head.activeGenId !== null`, and rejects tombstoned or obsolete generations).
7. **Task Attachment UI:** `src/features/attachments/TaskAttachmentModalClient.tsx`.

### 2.2 Deep Architectural Invariant Analysis
- **Invariant 1: Tenant Membership Scoping.** `deleteAttachmentTransactionally` verifies `attachment.task.project.organization.memberships.some({ userId })`. If the user is not a member, `db.attachment.findFirst` returns `null` and throws `"Attachment record not found in database."` (preventing ID enumeration).
- **Invariant 2: Lock Order & Revalidation.** Acquires locks in deterministic canonical order: `Project -> Task -> Attachment -> VectorEntityHead`. Under lock, revalidates `lockedFile.taskId === parentTaskId` and `lockedFile.task.project.orgId === orgId`.
- **Invariant 3: Atomicity.** `tombstoneEntityHead`, `recordDomainDeletionIntent(DELETE_ATTACHMENT)`, `attachment.delete`, and `organization.update({ storageUsed: { decrement } })` occur inside a single PostgreSQL transaction.
- **Invariant 4: Vector Tombstoning & RAG Exclusion.** `tombstoneEntityHead` writes `isTombstone: true`, `tombstonedAt: new Date()`, and clears `activeGenId: null`. The RAG retriever (`src/lib/vector/retreiver.ts`) rejects any entity where `isTombstone` is true or `activeGenId` is null. Thus, the attachment becomes invisible to semantic search immediately upon commit, even before physical Pinecone vector deletion occurs.
- **Invariant 5: Stale Worker Rejection.** If an embedding worker was already generating vectors when deletion occurred, attempting to write or activate vectors calls `markGenerationWritten` or `activateGeneration`, which throws `TombstonedEntityError` upon inspecting `head.tombstonedAt`.
- **Invariant 6: Quota Decrement Exactly Once.** Storage quota is decremented inside the atomic PostgreSQL transaction using `decrement: BigInt(size)`. If the transaction rolls back, quota is not decremented.

### 2.3 Identified Failure-Path Gap (CRITICAL)
In `src/lib/deletion/service.ts`:
```typescript
try {
  const vectorStore = getTenantVectorStore(orgId);
  await vectorStore.deleteByTask(attachmentId);
  const utResponse = await utapi.deleteFiles(fileKey);
  if (!utResponse.success) throw new Error("Failed to delete file from cloud storage.");
  return { success: true, ... };
} catch (externalCleanupError) {
  dispatchDomainOutboxBatch(10).catch(() => {});
  throw externalCleanupError; // <-- RE-THROWS AFTER POSTGRES COMMIT!
}
```
**Consequence:**
When external cleanup fails (e.g., UploadThing temporary API glitch or Pinecone latency), `deleteAttachmentTransactionally` re-throws `externalCleanupError`.
In `TaskAttachmentModalClient.tsx`, `handleDelete` catches the error, alerts the user `"Failed to delete attachment"`, and leaves the attachment visible in the UI!
However, the database row is **already deleted**, the quota is **already decremented**, and the **durable outbox intent is already persisted** for background retry. If the user refreshes, the item is gone; if the user clicks delete again, it fails with `"Attachment record not found"`.
**Resolution Required for M8:**
- Refactor the action contract: distinguish genuine pre-commit rejection from post-commit asynchronous background cleanup pending.
- Return `{ success: true, dbDeleted: true, cleanupPending: boolean, message: string }`.
- Update the UI to show informative feedback (e.g., Sonner toast: "Attachment deleted. Background cloud cleanup queued." vs "Attachment permanently deleted.").
- Add a confirmation dialog, loading spinner per item, and disable duplicate clicks while deletion is in-flight.

---

## 3. FC-031: Organization Execution Audit Log Viewer (`/audit`) Audit

### 3.1 Current Implementation Inventory
1. **Route:** `src/app/org/[orgId]/audit/page.tsx`.
2. **Current State:** Misaligned placeholder. Renders a code pastebin text box (`"Paste code or technical context"`) and streams AI code audit (`AuditStreamingView`), rather than displaying organizational execution audit logs.
3. **Database Schema:** `ExecutionAuditLog` in `prisma/schema.prisma` contains `id`, `runId`, `stepId`, `logLevel`, `eventType`, `message`, `payload`, `latencyMs`, `createdAt`. It relates to `WorkflowRun` and `StepRun`.
4. **Navigation:** `src/features/organizations/components/Sidebar.tsx` already links to `/org/${orgId}/audit` with label `"Audit Logs"` and icon `ShieldCheck`.

### 3.2 Schema & Attribution Gap Analysis
- `ExecutionAuditLog` does not have direct columns for `orgId`, `actorUserId`, `entityType`, `entityId`, or `status`.
- However, `ExecutionAuditLog` has a foreign key to `WorkflowRun` (`runId`), which links to `Workflow` (`workflowId`), which has `orgId`. Therefore, workflow execution audit logs can be strictly scoped to the tenant via:
  `where: { run: { workflow: { orgId } } }`.
- `ExecutionAuditLog` records saga compensation events (`COMPENSATION_STARTED`, `COMPENSATION_COMPLETED`, `COMPENSATION_FAILED`), operator control events (`OPERATOR_STEP_RETRY`, `OPERATOR_RUN_CANCELLED`), and step executions (`STEP_STARTED`, `STEP_FAILED`, `STEP_COMPLETED`).
- **Actor attribution:** When an operator triggers retry or cancel, `operatorActions.ts` records `payload: { operatorUserId, ... }`. When initiated by the system/worker, no user actor exists; the UI must honestly display `"System / workflow"`, never manufacturing an actor identity.
- **Standalone Security Events:** `ExecutionAuditLog` requires `runId` and `stepId` (non-nullable foreign keys to `WorkflowRun` and `StepRun`). Standalone security events (e.g. API key revocation, SSRF rejections outside workflows, rate limit violations, unauthorized access attempts) cannot and must not be forced into `ExecutionAuditLog` with fake run/step IDs.

### 3.3 Additive Schema Design for FC-031
To fulfill the mandate without mutating existing `ExecutionAuditLog` invariants or breaking cascade deletions, introduce a minimal additive, organization-scoped model:
```prisma
model SecurityAuditEvent {
  id          String    @id @default(cuid())
  orgId       String
  actorUserId String?
  eventType   String    // e.g., "SSRF_BLOCKED", "RATE_LIMIT_BLOCKED", "API_KEY_REVOKED", "UNAUTHORIZED_ACCESS_BLOCKED"
  entityType  String?   // e.g., "ApiKey", "Webhook", "Session", "Task"
  entityId    String?
  status      String    @default("SECURITY_BLOCKED") // "SECURITY_BLOCKED", "FAILED", "SUCCESS"
  message     String    @db.Text
  metadata    Json?
  ipAddress   String?
  createdAt   DateTime  @default(now())

  organization Organization @relation(fields: [orgId], references: [id], onDelete: Cascade)
  actor        User?        @relation(fields: [actorUserId], references: [id], onDelete: SetNull)

  @@index([orgId, createdAt])
  @@index([eventType])
}
```
**Read-Model Boundary Integration:**
The `/audit` server query will query `ExecutionAuditLog` (via `run.workflow.orgId`) and `SecurityAuditEvent` (via `orgId`), map them to a unified `AuditLogEntry` contract, sort deterministically (`createdAt DESC, id DESC`), and paginate with bounded limits. Secrets (authorization headers, tokens, private keys) are redacted at the read-model boundary.

---

## 4. FC-032: In-App Notification Feed & Delivery Preferences Audit

### 4.1 Current Implementation Inventory
1. **Bell Affordance:** The top navigation bar in `src/features/organizations/components/WorkspaceContentShell.tsx` contains an `OrgSwitcher` and a User Profile avatar button, but the notification bell is not yet mounted.
2. **Notification Data Model:** Does NOT exist. No `Notification` or `NotificationPreference` models exist in `prisma/schema.prisma`.
3. **Task Assignment Mutation Points:** Canonical operations `src/lib/tasks/create-task.ts` (`createTaskInOrg`) and `src/lib/tasks/update-task.ts` (`updateTaskInOrg`). Both operate within transactional boundaries and row locks.
4. **Workflow Outcome Mutation Points:** `src/lib/workflow/execution/evaluator.ts` (`advanceWorkflow`) transitions runs to `COMPLETED`, `FAILED`, and `REQUIRES_INTERVENTION`.
5. **Realtime Infrastructure:** Pusher is configured via `src/features/organizations/components/pusher/RealtimeListener.tsx` and `src/lib/pusher/server.ts`.
6. **External Email Status (FC-006):** Live Resend sending domain verification remains deferred per owner decision. Live email delivery must remain deactivated and not claimed as verified.

### 4.2 Architecture Decisions for FC-032
- **Notification Persistence:** Minimal additive schema:
  - `model Notification`: `id`, `orgId`, `recipientUserId`, `type`, `title`, `body`, `isRead`, `readAt`, `actionUrl`, `metadata`, `idempotencyKey` (`@unique`), `createdAt`.
  - `model NotificationPreference`: `id`, `orgId`, `userId`, `taskAssigned` (boolean, default true), `workflowSuccess` (boolean, default true), `workflowFailed` (boolean, default true), `emailEnabled` (boolean, default false - deferred per FC-006), `updatedAt`.
- **Durable Producers:**
  - **Task Assignment:** In `create-task.ts` and `update-task.ts`, when a task is created with an assignee or reassigned to a new user, check preferences and atomically persist a `Notification` with idempotency key `task:assign:${taskId}:${assigneeId}`. Suppress self-assignment when `actor.userId === assigneeId`. Do not generate duplicate notifications for unchanged assignees.
  - **Workflow Outcomes:** In `evaluator.ts` (or workflow terminal-state handler), on transition to `COMPLETED`, `FAILED`, or `REQUIRES_INTERVENTION`, determine recipients (e.g., ADMIN and MANAGER members of the workflow's organization, or initiator) and persist notifications with idempotency key `workflow:terminal:${runId}:${status}:${recipientUserId}`.
- **Header Popover UX:**
  - Mount `NotificationPopover.tsx` in `WorkspaceContentShell.tsx`.
  - Display unread badge count.
  - Popover displays list with category badges, relative time, click-to-navigate action URL.
  - "Mark as read" for individual notifications, and "Mark all as read".
  - Link to open notification preferences modal.

---

## 5. Invariant to Evidence Mapping Matrix

| Milestone | Invariant | Authority | Entry Point | Enforcement | Failure Path | Success Path | State Transition | Test Suite | Evidence Level |
|---|---|---|---|---|---|---|---|---|---|
| **FC-030** | Multi-tenant attachment deletion | `db.attachment` + `Membership` | `removeAttachment()` | Session `userId` & org membership | 404 / 403 / Error | 200 OK | `Attachment` deleted, Quota decremented, `VectorEntityHead` tombstoned | `fc030-attachment-deletion.test.ts` | E1, E2, E3 |
| **FC-030** | Immediate RAG exclusion | `VectorEntityHead.isTombstone` | Vector Retriever | `isTombstone: true` filter | N/A | Excluded from RAG | `activeGenId: null` | `fc030-vector-tombstone.test.ts` | E1, E2, E3 |
| **FC-030** | Accurate provider failure representation | `deleteAttachmentTransactionally` | UI action | Returns `cleanupPending: true` | Outbox retries | Item removed, Toast alerts | Outbox `PENDING` | `fc030-attachment-ui.test.tsx` | E1, E2 |
| **FC-031** | Tenant-scoped audit queries | `Workflow.orgId` & `SecurityAuditEvent.orgId` | `/org/[orgId]/audit` | `getOrgAccess(orgId)` | 404 / Empty | 200 Rendered | N/A | `fc031-audit-logs.test.ts` | E1, E2, E3 |
| **FC-031** | Redaction of sensitive payloads | Audit Read Service | Server query | Payload sanitizer | Redacted | Rendered `[REDACTED]` | N/A | `fc031-audit-redaction.test.ts` | E1, E2 |
| **FC-032** | Tenant & recipient isolated notifications | `Notification.orgId`, `Notification.recipientUserId` | `NotificationPopover` | `getOrgAccess(orgId)` & session user | 403 / Empty | 200 List/Count | `isRead: true`, `readAt: Date` | `fc032-notifications.test.ts` | E1, E2, E3 |
| **FC-032** | Assignment notification deduplication | `create-task.ts`, `update-task.ts` | Task mutation | `idempotencyKey` `@unique` | Conflict skipped | 1 row created | `Notification` created | `fc032-task-notification.test.ts` | E1, E2, E3 |
| **FC-032** | Preference enforcement | Notification Producer | Before insert | `NotificationPreference` check | Skipped | 1 row created | `Notification` created | `fc032-preferences.test.ts` | E1, E2, E3 |

---

## 6. Implementation Plan & Sequencing

1. **Step 1: Database Migration (Additive Only)**
   - Add `SecurityAuditEvent`, `Notification`, and `NotificationPreference` models to `prisma/schema.prisma`.
   - Generate and verify forward-only migration. Apply to Neon PostgreSQL database without resetting.
2. **Step 2: FC-030 Execution**
   - Refactor `deleteAttachmentTransactionally` and `removeAttachment` to return clean discriminated results (`cleanupPending`).
   - Enhance `TaskAttachmentModalClient.tsx` with accessible confirmation modal, loading states, and accurate error/cleanup toasts.
   - Author unit/integration tests and verify RAG exclusion.
3. **Step 3: FC-031 Execution**
   - Create `src/lib/audit/service.ts` to merge `ExecutionAuditLog` and `SecurityAuditEvent` with secret redaction and bounded pagination.
   - Build `src/features/audit/components/AuditLogTable.tsx` with actor/category/status filters, pagination, responsive cards, and loading/empty states.
   - Replace `/org/[orgId]/audit/page.tsx` with the new production viewer.
   - Author multi-tenant E2/E3 tests.
4. **Step 4: FC-032 Execution**
   - Create notification service and server actions (`src/app/actions/notifications/`).
   - Wire task assignment notifications in `create-task.ts` and `update-task.ts`.
   - Wire workflow terminal notifications in `evaluator.ts`.
   - Create `NotificationPopover.tsx` and `NotificationPreferencesModal.tsx`. Mount bell in `WorkspaceContentShell.tsx`.
   - Author E2/E3 tests for atomicity, deduplication, and multi-tenant scoping.
5. **Step 5: Browser E2E Journeys & Regression Suite**
   - Run Playwright E2E covering attachment deletion, audit log inspection, and notification feed interactions.
   - Run full regression suite.
6. **Step 6: Documentation & Completion Tracker**
   - Dev logs for FC-030, FC-031, FC-032.
   - Final M8 verification report.
   - Update canonical tracker to `IMPLEMENTATION COMPLETE & VERIFIED — OWNER ACCEPTANCE PENDING`.

---
*Phase 0 Audit Complete. Proceeding to Step 1 (Schema & Migration).*
