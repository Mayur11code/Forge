# Milestone M8 Verification Deliverable: Files, Search, Notifications & Audit Experience

**Date:** 2026-11-28  
**Protocol:** UPPR Rev 4.1  
**Milestone:** M8 — Files, Search, Notifications & Audit Experience  
**Assignments:** FC-030, FC-031, FC-032  
**Target Database:** Neon Serverless PostgreSQL (`ep-muddy-water-ah607io6-pooler.c-3.us-east-1.aws.neon.tech/neondb`)  
**Status:** `IMPLEMENTATION COMPLETE & VERIFIED — OWNER ACCEPTANCE PENDING`

---

## 1. Executive Summary & Verification Matrix

All three product assignments of Milestone M8 have been implemented, integrated, and verified across all evidence layers specified by Protocol UPPR Rev 4.1.

| Assignment | Capability | Static Typecheck (E1) | Unit & UI Tests (E2) | Real DB Concurrency (E3) | Browser E2E (Playwright) | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **FC-030** | Attachment Deletion UX with Asynchronous Vector Tombstoning | 0 errors | 11/11 passing (6 unit + 5 UI) | 2/2 passing (`fc030-attachment-concurrency.realdb.test.ts`) | Passed (`PW-M8-03`) | **COMPLETE & VERIFIED** |
| **FC-031** | Organization Execution Audit Log Viewer (`/audit`) | 0 errors | 10/10 passing (5 service + 5 UI) | 3/3 passing (`fc031-audit-isolation.realdb.test.ts`) | Passed (`PW-M8-01`) | **COMPLETE & VERIFIED** |
| **FC-032** | In-App Notification Feed & Delivery Preferences | 0 errors | 14/14 passing (9 service + 5 UI) | 4/4 passing (`fc032-notifications.realdb.test.ts`) | Passed (`PW-M8-02`) | **COMPLETE & VERIFIED** |
| **TOTAL** | **Milestone M8 Overall** | **0 errors** | **35/35 passing** | **9/9 passing** | **3/3 passing** | **IMPLEMENTATION COMPLETE & VERIFIED — OWNER ACCEPTANCE PENDING** |

---

## 2. Invariant Verification & Architectural Guarantees

### 2.1 FC-030 — Attachment Deletion & Vector Tombstoning Invariants
1. **Multi-Tenant Scoping:** Caller membership verified through `Attachment -> Task -> Project -> Organization -> Membership`. Non-members and foreign organizations receive `404 / Forbidden`.
2. **Deterministic Locking Order:** Enforces `Project -> Task -> Attachment` row locks during transactional deletion, preventing deadlocks under concurrent execution.
3. **Transactional Atomicity:** Database deletion, storage quota decrement, `VectorEntityHead` tombstoning, and `DomainOutboxEvent` (`DELETE_ATTACHMENT`) commit in a single PostgreSQL transaction.
4. **Post-Commit Cloud Error Resilience:** If external cloud storage (UploadThing) or Pinecone deletion fails after PostgreSQL commit, the database transaction is NOT rolled back. The service returns `cleanupPending: true` and queues background outbox retry.
5. **Truthful UI Semantics:** The deletion modal presents an in-situ confirmation dialog. If cloud purge is deferred, the UI displays `toast.info` notifying that external cleanup is queued, never claiming an error when database deletion succeeded.
6. **Concurrent Deletion Idempotency:** Genuine concurrent deletion requests on the same attachment execute safely: exactly one caller deletes the record and decrements storage quota; subsequent callers receive `404 Not Found` without double-decrementing quota.

### 2.2 FC-031 — Organization Execution & Security Audit Viewer Invariants
1. **Additive Schema Integrity:** Introduced `SecurityAuditEvent` via forward migration `20261128145450_m8_audit_notifications`. Left `ExecutionAuditLog` unmodified, avoiding fake workflow runs.
2. **Tenant Boundary Defense:** The `/audit` route and `getAuditLogsAction` strictly scope queries to the authenticated tenant. Cross-tenant navigation is blocked with `404 Not Found`.
3. **Unified Read-Model Aggregation:** Seamlessly merges workflow execution logs (scoped via `run.workflow.orgId`) and security audit events (scoped via `orgId`).
4. **Recursive Secret Redaction:** `redactAuditMetadata` recursively scrubs sensitive keys (`password`, `token`, `secret`, `key`, `credential`, `auth`, `authorization`) across deeply nested objects and arrays.
5. **Honest Attribution:** Accurately attributes known actors by resolving `actorUserId` and `operatorUserId`. For unrecorded or legacy records, honestly renders `System / workflow`.
6. **Deterministic Pagination:** Merges records in-memory and sorts by composite key (`timestamp DESC`, `id ASC`) with bounded 15-per-page pagination.

### 2.3 FC-032 — In-App Notification Feed & Preferences Invariants
1. **Durable Persistence:** All notifications are stored in PostgreSQL (`Notification` model) with tenant and recipient user foreign keys.
2. **Delivery Preference Gating:** Dispatched notifications check `NotificationPreference`; dropped automatically if user disabled notifications for that category.
3. **Self-Assignment Suppression:** If the creator of a task assigns it to themselves, no notification is generated.
4. **Database-Enforced Idempotency:** Unique constraint on `idempotencyKey` prevents duplicate notifications from retry loops or concurrent workers.
5. **Reassignment Sensitivity:** Reassignment notifications trigger only when the assignee actually changes; no-op updates generate zero notifications.
6. **Workflow Terminal Triggering:** Evaluator transitions to `COMPLETED`, `FAILED`, and `REQUIRES_INTERVENTION` authoritatively dispatch terminal notifications to the workflow creator.
7. **FC-006 Scope Preservation:** In-app notification feed is fully functional. Resend live email delivery remains deferred per explicit owner acceptance; the preferences modal clearly communicates this via an amber `DEFERRED` badge.

---

## 3. Test Evidence & Regression Audit

### Static & Lint Validation
- `npx tsc --noEmit`: 0 errors.
- `npx eslint src/features/audit src/features/notifications src/features/attachments src/lib/audit src/lib/notifications src/app/actions/audit src/app/actions/notifications src/tests/e2e/m8-journeys.spec.ts`: 0 errors, 0 warnings.

### Automated Unit & UI Tests (Level E2) — 35/35 Passing
- `src/tests/attachments/fc030-attachment-deletion.test.ts` (6 tests)
- `src/tests/attachments/fc030-attachment-ui.test.tsx` (5 tests)
- `src/tests/audit/fc031-audit-logs.test.ts` (5 tests)
- `src/tests/audit/fc031-audit-table.test.tsx` (5 tests)
- `src/tests/notifications/fc032-notifications.test.ts` (9 tests)
- `src/tests/notifications/fc032-popover-ui.test.tsx` (5 tests)

### Real Database Concurrency & Boundary Tests (Level E3) — 9/9 Passing
- `src/tests/attachments/fc030-attachment-concurrency.realdb.test.ts` (2 tests)
  - Interleaved concurrent deletion race condition.
  - Cross-tenant deletion rejection against live Neon PostgreSQL.
- `src/tests/audit/fc031-audit-isolation.realdb.test.ts` (3 tests)
  - Real database tenant isolation between Org A and Org B.
  - Read-model aggregation of `ExecutionAuditLog` and `SecurityAuditEvent`.
  - Secret redaction persistence verification.
- `src/tests/notifications/fc032-notifications.realdb.test.ts` (4 tests)
  - Real database notification tenant boundary isolation.
  - Atomic task creation assignment notification.
  - Task reassignment notification triggering.
  - Workflow terminal dispatcher notification delivery.

### Browser E2E Automated Tests (Playwright) — 3/3 Passing
- `src/tests/e2e/m8-journeys.spec.ts`:
  - `PW-M8-01`: Organization Execution & Security Audit Log Viewer (`/audit`), dynamic category filtering, redacted metadata inspection dialog, cross-tenant denial.
  - `PW-M8-02`: In-app notification feed popover, dynamic unread badge count ("2" -> "1" -> hidden), mark-as-read, delivery preferences modal with FC-006 deferred notice.
  - `PW-M8-03`: Task attachment deletion UX, accessible confirmation dialog, cancellation retention, confirmed deletion DOM removal and empty state update.

---

## 4. Working Tree State & Pre-Existing Work Preservation

All pre-existing working-tree modifications from M6 and M7 have been strictly preserved.
Current Git branch: `feat/m1-identity-and-latenight-landing`.
No files were reset, cleaned, or discarded.

---

## 5. Owner Acceptance Checklist (Milestone M8)

The implementation is verified and ready for owner inspection:

- [ ] **FC-030 Verification:**
  - [ ] Open task detail page with an attachment (`/org/[orgId]/projects/[projectId]/tasks/[taskId]`).
  - [ ] Click the paperclip button to open the Attachments modal.
  - [ ] Click the trash icon next to an attachment; confirm that the modal prompts: *"Permanently delete file and purge vector index?"*.
  - [ ] Click "Cancel"; verify the attachment remains intact.
  - [ ] Click trash icon again and click "Confirm Delete"; verify the file is removed immediately and success toast appears.
- [ ] **FC-031 Verification:**
  - [ ] In the sidebar, click "Audit Logs" to navigate to `/org/[orgId]/audit`.
  - [ ] Verify that workflow execution records, saga compensations, and security events appear with formatted timestamps and color-coded status badges.
  - [ ] Filter by Event Category (e.g. `Security Event`) and verify table updates.
  - [ ] Click "Payload" on a record; verify that sensitive values are displayed as `[REDACTED]`.
  - [ ] In the browser URL bar, change the org slug to a foreign org slug; verify that the page displays `404 Not Found`.
- [ ] **FC-032 Verification:**
  - [ ] Inspect the header notification bell; confirm unread badge reflects unread count.
  - [ ] Click the bell to open the notification feed popover.
  - [ ] Click the checkmark icon on a notification; confirm the badge count decrements by 1.
  - [ ] Click "Mark all read"; confirm the unread badge clears.
  - [ ] Click the settings gear icon in the popover; verify that the "Delivery Preferences" modal opens displaying toggles and the FC-006 `DEFERRED` badge.
  - [ ] Toggle a preference and click "Save Preferences"; verify the confirmation toast appears.

---

**Final Milestone Status:** `IMPLEMENTATION COMPLETE & VERIFIED — OWNER ACCEPTANCE PENDING`  
*(Per Protocol UPPR Rev 4.1, final acceptance is reserved exclusively for the product owner).*
