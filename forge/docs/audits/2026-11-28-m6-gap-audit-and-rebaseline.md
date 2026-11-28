# FORGE M6 — READ-ONLY GAP AUDIT & ARCHITECTURE REBASELINE
**Milestone:** M6 — Workflow Execution & Run Center (`FC-024`, `FC-025`, `FC-026`)  
**Protocol:** UPPR Rev 4.1  
**Date:** 2026-11-28  
**Repository:** `Mayur11code/Forge`  
**Application Root:** `forge/`  
**Git Baseline:** `feat/m1-identity-and-latenight-landing` | HEAD `40a23ee` | Clean working tree  

---

## 1. Executive Summary

Milestone M5 successfully delivered and owner-accepted all seven workflow actions (`task.create`, `task.update`, `comment.create`, `email.send`, `report.generate`, `logic.condition`, `http.request`), along with reverse saga compensation, multi-field CAS atomic rollback, and 16 SSRF egress protection vectors.

Milestone M6 addresses **Workflow Execution & Run Center** (`FC-024`, `FC-025`, `FC-026`).

This audit establishes the exact source reality of the existing run routes, React components, Prisma data models, evaluator state machines, and authorization boundaries before any code modifications occur.

---

## 2. Source Baseline & Working Tree Status

- **Current Git Branch:** `feat/m1-identity-and-latenight-landing`
- **Current HEAD Commit:** `40a23ee` (`docs(tracker): update milestone roadmap and visual dependency graphs for M3-M5 completion`)
- **Working Tree State:** Completely clean (`nothing to commit, working tree clean`).
- **Milestone Tracker Reconciliation:**
  - Milestones M0 through M5 are **COMPLETE & ACCEPTED**.
  - All 147 Jest test suites passing (2,200/2,200 tests green).
  - Real PostgreSQL concurrency verified (4/4 tests passing in `m5-task-update-compensation.realdb.test.ts`).
  - Next.js typegen and `tsc --noEmit` passing with 0 errors.
  - ESLint passing with 0 errors.

---

## 3. Existing UI Inspection & Gap Analysis

### 3.1 Route: `/org/[orgId]/runs`
- **Actual State:** The directory `src/app/org/[orgId]/runs/` contains ONLY `[runId]/`.
- **Finding:** There is **no index route** (`page.tsx`) under `src/app/org/[orgId]/runs`. Requesting `/org/[orgId]/runs` currently 404s.
- **Required:** Implement `src/app/org/[orgId]/runs/page.tsx` and `src/features/organizations/components/RunsTable.tsx`.

### 3.2 Navigation: `Sidebar.tsx`
- **Actual State:** In [src/features/organizations/components/Sidebar.tsx](file:///C:/Users/Mayur/Desktop/Forge/Forge/forge/src/features/organizations/components/Sidebar.tsx#L65-L80), `navItems` includes `Dashboard`, `Projects`, `Tasks`, `Workflow`, `AI Assistant`, `Audit Logs`, `Members`, and `Settings`.
- **Finding:** The **Runs** navigation item is completely absent.
- **Required:** Add `{ label: "Runs", href: `/org/${orgId}/runs`, icon: Activity, group: "work" }` right after `Workflow`.

### 3.3 Run Detail Page: `src/app/org/[orgId]/runs/[runId]/page.tsx`
- **Actual State:** Lines 52–56 read:
  ```ts
  const rawNodes = (run.workflow.uiNodes as unknown as AppNode[]) ?? [];
  const rawEdges = (run.workflow.uiEdges as unknown as AppEdge[]) ?? [];
  ```
- **Critical Architectural Flaw:** The run detail page currently reads the **mutable, current draft** (`run.workflow.uiNodes` / `uiEdges`) rather than the run's **persisted immutable snapshot** (`run.definitionSnapshot`). If an operator edits a workflow after a run executed, inspecting the historical run would display the edited graph rather than the graph that actually executed.
- **Required:** Hydrate graph nodes and edges from `run.definitionSnapshot.definition.nodes` and `edges` (or `uiNodes` / `uiEdges`), verifying `run.definitionHash` via `verifyWorkflowSnapshotIntegrity`. Provide safe, explicit legacy fallback only when no snapshot exists.

### 3.4 Live Viewer & Timeline: `WorkflowLiveViewer.tsx` & `WorkflowRunDashboard.tsx`
- **Actual State:**
  - In `WorkflowLiveViewer.tsx`, `ReactFlow` has `elementsSelectable={true}`, but **no `onNodeClick` handler**.
  - In `WorkflowRunDashboard.tsx`, timeline steps are plain non-interactive divs (`<div className="flex items-center ...">`).
  - No inspector drawer exists. Clicking a step or node does nothing.
  - Inputs, outputs, error messages, and retry attempts are hidden from the operator.
- **Required:** Implement `src/features/organizations/components/workflow/StepInspectorDrawer.tsx` synchronized between React Flow node selection and Timeline item clicks.

---

## 4. Execution Data Model & State Machine Audit

### 4.1 Enums in `prisma/schema.prisma`
- **`WorkflowExecutionStatus`:**
  - Values: `PENDING`, `RUNNING`, `COMPLETED`, `FAILED`, `ROLLING_BACK`, `ROLLED_BACK`, `REQUIRES_INTERVENTION`.
  - **Gap:** Does **not** contain `CANCELLED`.
- **`StepExecutionStatus`:**
  - Values: `PENDING`, `RUNNING`, `SUCCESS`, `FAILED`, `CANCELLED`, `RETRYING`, `SKIPPED`, `COMPENSATING`, `COMPENSATED`, `COMPENSATION_FAILED`, `COMPENSATION_RETRYING`.
  - `CANCELLED` is already present for step runs.

### 4.2 Status Semantics
- `WorkflowRun.status`:
  - `ROLLED_BACK` indicates the entire run was compensated.
  - `REQUIRES_INTERVENTION` indicates an unrecoverable compensation failure (e.g. CAS conflict or terminal compensation failure).
  - A forward-only additive PostgreSQL migration `ALTER TYPE "WorkflowExecutionStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';` is required to cleanly represent operator cancellations without conflating `FAILED` or `ROLLED_BACK`.
- `StepRun.status`:
  - `COMPENSATED` belongs strictly to `StepRun`, not `WorkflowRun`.

### 4.3 Trigger Attribution
- `WorkflowRun` has relation `triggerDispatch: WorkflowTriggerDispatch?`.
- `WorkflowTriggerDispatch` has `domainEvent: DomainEventOutbox` which records `eventType` (e.g., `task.created`, `task.updated`, `task.completed`, `project.created`) and `originType`.
- When `triggerDispatch` is null, the run was initiated manually via canvas/test-run action (`initialContext.trigger.outputs` or snapshot trigger definition).
- Trigger source in Run History can be accurately derived as:
  - Event Trigger: `dispatch.domainEvent.eventType` (e.g. `task.created`)
  - Manual Trigger: `"Manual"` / `"Test Run"`
  - Legacy: `"Legacy"` (when metadata is absent)

---

## 5. Authorization & Multi-Tenant Boundaries

- **Organization Resolution:** `getOrgAccess(orgId)` resolves authenticated session and organization membership from PostgreSQL.
- **Tenant Scope Enforcement:**
  - Run list: `where: { workflow: { organization: { id: access.organization.id } } }`.
  - Run detail: `where: { id: runId, workflow: { organization: { id: access.organization.id } } }`.
- **Privileged Operator Controls:**
  - Server actions `retryWorkflowRun` and `cancelWorkflowRun` must explicitly enforce:
    ```ts
    if (access.membership.role !== "ADMIN" && access.membership.role !== "MANAGER") {
      return { success: false, error: "FORBIDDEN: Admin or Manager role required." };
    }
    ```
  - `MEMBER` role is strictly denied operator controls.

---

## 6. Retry & Cancellation Concurrency Invariants

### 6.1 Retry Invariants (`FC-026`)
1. **Target Validation:** Only a specific failed `StepRun` (`status: "FAILED"`) can be retried. Completed upstream steps (`SUCCESS`) must be preserved.
2. **Intervention Guard:** If a run is in `REQUIRES_INTERVENTION` due to a compensation failure (`COMPENSATION_FAILED`), forward retry is blocked.
3. **Irreversible Action Policy:** Actions with irreversible external side effects (`email.send`, `http.request`) require explicit operator confirmation (`confirmIrreversible: true`) with duplicate-side-effect warning.
4. **Outbox Atomicity:** Retry atomically updates `StepRun.status = "PENDING"`, increments `attempts`, sets `WorkflowRun.status = "RUNNING"`, records `WorkflowOutbox` event with generation `attempts + 1`, and logs `ExecutionAuditLog`.

### 6.2 Cancellation Invariants (`FC-026`)
1. **Eligibility:** Only active runs (`PENDING` or `RUNNING`) can be cancelled. Already terminal runs return `ALREADY_TERMINAL`.
2. **Cooperative Cancellation:**
   - Pending/retrying steps are atomically updated to `CANCELLED`.
   - If any steps completed (`SUCCESS`), run enters `ROLLING_BACK` with cancellation metadata to execute reverse saga compensation.
   - When all compensations settle, if no compensation failed, run enters `CANCELLED`.
   - If no steps completed, run transitions directly to `CANCELLED`.
3. **Worker Fencing / Ghost Busting:** Arriving worker messages for a cancelling or cancelled run are dropped/ghost-busted, preventing any new forward action execution.

---

## 7. Implementation Roadmap & Sequence

1. **Schema & Migration:**
   - Add `CANCELLED` to `WorkflowExecutionStatus` enum in `prisma/schema.prisma`.
   - Create forward-only migration `20261128180000_m6_workflow_run_cancellation/migration.sql`.
   - Run `npx prisma generate`.
2. **FC-024 (Run History Index):**
   - Create `src/app/org/[orgId]/runs/page.tsx` with server-side pagination, sorting, status mapping, and duration calculations.
   - Create `src/features/organizations/components/RunsTable.tsx`.
   - Add `Runs` (`Activity` icon) to `src/features/organizations/components/Sidebar.tsx`.
3. **FC-025 (Step Inspector Drawer & Immutable Snapshot):**
   - Refactor `src/app/org/[orgId]/runs/[runId]/page.tsx` to hydrate from immutable `definitionSnapshot` with hash verification.
   - Create `src/features/organizations/components/workflow/StepInspectorDrawer.tsx` with identity, timing, resolved inputs, outputs, errors, and deep secret redaction.
   - Wire node click and timeline selection in `WorkflowRunDashboard.tsx` and `WorkflowLiveViewer.tsx`.
4. **FC-026 (Operator Controls):**
   - Create `src/app/actions/workflows/operatorActions.ts` implementing `retryWorkflowRun` and `cancelWorkflowRun`.
   - Add retry and cancel buttons with confirmation dialogs in `WorkflowRunDashboard.tsx`.
   - Update evaluator terminal convergence to transition to `CANCELLED` when cancellation was requested.
5. **Verification & Testing:**
   - Write unit and integration test suites: `fc024-run-history.test.ts`, `fc025-step-inspector.test.tsx`, `fc026-operator-controls.test.ts`.
   - Execute against real PostgreSQL test database (E3).
   - Verify full repository suite (147+ suites), typecheck, and linting.
6. **Documentation & Tracking:**
   - Dev-logs for FC-024, FC-025, FC-026.
   - Final M6 Delivery Report.
