# Dev-Log: FC-026 — Operator Controls: Retry Failed Step & Cancel Run

**Date:** 2026-11-28  
**Milestone:** M6 — Workflow Execution & Run Center  
**Assignment:** FC-026  
**Protocol:** UPPR Rev 4.1  
**Status:** COMPLETE (E1, E2, E3 Verified)

---

## 1. Objective & Scope

Milestone M6 requires authorized operators to be able to safely retry failed workflow steps and cancel runaway or in-flight executions directly from the Run Center UI without shell access, database tampering, or manipulating background queues.

---

## 2. Implementation Deliverables

### A. Schema Migration for Execution Cancellation
- Added `CANCELLED` status to `WorkflowExecutionStatus` in `prisma/schema.prisma`.
- Created forward migration `prisma/migrations/20261128180000_m6_workflow_run_cancellation/migration.sql`.
- Applied migration successfully to PostgreSQL via `npx prisma migrate deploy`.

### B. Operator Server Actions (`src/app/actions/workflows/operatorActions.ts`)
- **`retryWorkflowRun`**:
  - Enforces active session and `ADMIN` or `MANAGER` role in the organization.
  - Verifies immutable execution snapshot integrity (`verifyWorkflowSnapshotIntegrity`).
  - Blocks retry if the run contains an unresolved `COMPENSATION_FAILED` dead letter.
  - Rejects irreversible actions (`email.send`, `http.request`) unless operator explicitly sets `confirmIrreversible: true`.
  - Atomically resets StepRun status to `PENDING`, increments `attempts`, clears `error`.
  - Enqueues a `WorkflowOutbox` event (`EXECUTE_WORKFLOW_NODE`) with an incremented `dispatchGeneration`.
  - Emits a durable `OPERATOR_RETRY` audit log with operator identity.
  - Calls `drainWorkflowOutbox` to dispatch immediately.
- **`cancelWorkflowRun`**:
  - Enforces active session and `ADMIN` or `MANAGER` role.
  - Rejects terminal runs (`COMPLETED`, `FAILED`, `ROLLED_BACK`, `CANCELLED`).
  - Atomically ghost-busts pending and retrying steps to `CANCELLED`.
  - If completed steps exist: transitions run status to `ROLLING_BACK`, merges cancellation metadata into context, and initiates reverse saga rollback via `initiateWorkflowRollback`.
  - If zero completed steps exist: transitions run status immediately to `CANCELLED`.
  - Records durable `RUN_CANCELLED` or `RUN_CANCELLATION_REQUESTED` audit log.

### C. UI Integration (`WorkflowRunDashboard.tsx` & `StepInspectorDrawer.tsx`)
- Integrated "Cancel Run" button in dashboard header, visible to authorized operators on active runs.
- Cancellation confirmation modal with reason capture.
- Integrated "Retry Failed Step" button in the inspector drawer for failed steps, with irreversible action warning and confirmation checkbox.

---

## 3. Verification & Evidence (UPPR Rev 4.1)

- **E1 (Static Inspection & Invariants):** Clean compilation under `tsc` and ESLint. Maintained architectural boundary invariant that UI server actions do not directly invoke `advanceWorkflow`.
- **E2 (Unit & Mock Tests):** Created `src/tests/workflow/fc026-operator-controls.test.ts` verifying:
  - Role authorization (`MEMBER` rejected with `FORBIDDEN`).
  - Cross-tenant rejection.
  - Tampered snapshot rejection.
  - Irreversible action confirmation requirement.
  - Atomic retry and outbox generation.
  - Ghost-busting on zero-progress cancellation.
  - Reverse saga rollback initiation on cancellation with completed steps.
- **E3 (Real PostgreSQL Concurrency Tests):** Created `src/tests/workflow/m6-operator-controls.realdb.test.ts` using two independent database connections (`db` and `db2`) against PostgreSQL:
  - Verified atomic retry and durable outbox insertion in real DB transaction.
  - Verified atomic cancellation and ghost-busting in real DB transaction.
  - Verified concurrent cancellation race condition handling between independent connections.
