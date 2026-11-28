# Dev-Log: FC-030 — Attachment Deletion UX with Asynchronous Vector Tombstoning

**Date:** 2026-11-28  
**Milestone:** M8 — Files, Search, Notifications & Audit Experience  
**Assignment:** FC-030  
**Protocol:** UPPR Rev 4.1  
**Status:** COMPLETE (E1, E2, E3, Browser E2E Verified)

---

## 1. Objective & Scope

Establish end-to-end, resilient attachment deletion across database records, external cloud file storage (UploadThing), Pinecone vector embeddings, and search retrieval state.

The workflow must uphold tenant security, transactional atomicity, storage quota reconciliation, idempotency against duplicate deletion requests, and truthful client semantics when downstream cloud cleanup is asynchronous or requires retry.

---

## 2. Implementation Deliverables

### A. Authoritative Deletion Service Refinement (`forge/src/lib/deletion/service.ts`)
- Preserved canonical hierarchy locking: `Project -> Task -> Attachment` row locks with authoritative tenant verification (`Attachment -> Task -> Project -> Organization -> Membership`).
- Refactored `deleteAttachmentTransactionally` return signature to return a discriminated union `{ success: true, cleanupPending: boolean, fileKey: string }`.
- Guaranteed that if PostgreSQL commits the transactional deletion, quota decrement, vector head tombstone, and `DomainOutboxEvent` (`DELETE_ATTACHMENT`), downstream external provider errors (UploadThing/Pinecone) do not throw or rollback the committed state. Instead, they flag `cleanupPending: true` and rely on durable outbox retries.

### B. User Experience & Confirmation Dialog (`forge/src/features/attachments/TaskAttachmentModalClient.tsx`)
- Integrated accessible, in-situ confirmation dialog preventing accidental deletions: *"Permanently delete file and purge vector index?"*.
- Implemented duplicate-click suppression (`deletingId` state lock) to eliminate concurrent duplicate execution attempts from the client.
- Added truthful toast messaging:
  - Immediate `toast.success("Attachment removed successfully.")` when synchronous cloud purge succeeds.
  - Informative `toast.info("Attachment removed from database. External storage cleanup queued.")` when cloud cleanup is queued for background retry.
  - Transparent `toast.error(errorMessage)` when deletion is rejected before database commit (e.g., cross-tenant denial).
- Removed the deleted attachment instantly from client state upon database confirmation.

### C. Server Actions Integration (`forge/src/app/actions/Tasks/attachments.ts`)
- Replaced ambiguous error handling with authoritative discriminated response forwarding `cleanupPending` status to the client.
- Maintained server-side session and membership authentication via `getOrgAccess`.

---

## 3. Verification & Evidence (UPPR Rev 4.1)

### Level E1 — Static Type Safety & Build
- `npx tsc --noEmit`: 0 errors.
- ESLint: 0 warnings, 0 errors in `TaskAttachmentModalClient.tsx` and `deletion/service.ts`.

### Level E2 — Unit & Component Tests
- `forge/src/tests/attachments/fc030-attachment-deletion.test.ts` (6 tests passing):
  - Invariant 1: Multi-tenant boundary isolation rejects foreign deletion requests.
  - Invariant 2: Row-level lock ordering strictly enforced.
  - Invariant 3: Transactional atomicity (DB record, storage quota, vector tombstone, outbox event).
  - Invariant 4: Exact quota decrement (no double-decrement).
  - Invariant 5: Pinecone cleanup scoped to authoritative org namespace.
  - Invariant 6: Resilient post-commit cloud failure returns `cleanupPending: true`.
- `forge/src/tests/attachments/fc030-attachment-ui.test.tsx` (5 tests passing):
  - Renders attachment list and accessible delete triggers.
  - Opens confirmation dialog on delete trigger.
  - Canceling retains the file and dismisses confirmation dialog.
  - Confirming executes deletion and shows success toast.
  - Truthfully informs user when cloud cleanup is queued for background retry.

### Level E3 — Real PostgreSQL Integration & Concurrency
- `forge/src/tests/attachments/fc030-attachment-concurrency.realdb.test.ts` (2 tests passing):
  - Concurrent deletion race condition: two simultaneous deletion requests result in exactly one successful deletion, exactly one storage quota decrement, and zero orphaned records.
  - Cross-tenant denial against real Neon database: returns `404 / Forbidden`, leaves target attachment intact.

### Browser E2E — Playwright Automated Acceptance
- `forge/src/tests/e2e/m8-journeys.spec.ts` (`PW-M8-03`):
  - Logs into task detail page with linked attachment.
  - Opens Attachments modal, triggers delete, validates confirmation dialog prompt.
  - Verifies cancellation retains attachment in DOM.
  - Executes confirmation delete: validates immediate DOM removal and empty state update.
