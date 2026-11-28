# Dev-Log: FC-025 — Step Timeline & Input/Output Inspector Drawer

**Date:** 2026-11-28  
**Milestone:** M6 — Workflow Execution & Run Center  
**Assignment:** FC-025  
**Protocol:** UPPR Rev 4.1  
**Status:** COMPLETE (E1, E2, E3 Verified)

---

## 1. Objective & Scope

Milestone M6 requires granular, interactive execution observability down to individual workflow steps. Operators must be able to inspect exact resolved inputs, outputs, error stacks, timing, and retry metrics for every node in a workflow execution run (`/runs/[runId]`).

Prior to FC-025, `WorkflowRunDashboard` rendered step names in a static sidebar, but clicking nodes or timeline items did nothing; input/output payloads and error messages were inaccessible.

---

## 2. Implementation Deliverables

### A. Deep Secret Redaction (`redactSecretsDeep`)
- Built deep, recursive redaction algorithm in `StepInspectorDrawer.tsx`.
- Matches sensitive property keys via regex: `/password|secret|token|apikey|authorization|auth|privatekey|cookie/i`.
- Recursively redacts values in nested objects and arrays up to depth 6, replacing with `[REDACTED_SECRET]`.
- Applied during both React UI rendering and clipboard copy operations to prevent accidental secret leakage.

### B. Step Inspector Drawer (`StepInspectorDrawer.tsx`)
- Constructed slide-over inspector drawer showing:
  - Step identity, node ID, status badge, action/trigger type icon.
  - Forward attempts and saga compensation attempts.
  - Started at, completed at, and calculated duration.
  - Error diagnostics banner with full error message and stack trace.
  - Formatted JSON views of resolved inputs and produced outputs.
  - One-click copy buttons with visual feedback.
  - Keyboard accessible: closes on Escape key press or close button.

### C. Live Graph & Timeline Interactive Binding
- Updated `WorkflowLiveViewer.tsx` with `onNodeClick` handler bound to ReactFlow canvas nodes.
- Updated `WorkflowRunDashboard.tsx` to bind node clicks and timeline row clicks to `selectedStepId`.
- Preserved memoized ReactFlow canvas rendering to prevent unnecessary redraws during live SSE updates.

### D. Snapshot Integrity & Defense-in-Depth
- In `src/app/org/[orgId]/runs/[runId]/page.tsx`, executed cryptographic verification of `run.definitionSnapshot` against `run.definitionHash` via `verifyWorkflowSnapshotIntegrity`.
- If snapshot hash validation fails, renders a prominent security alert banner informing operators that definition integrity is compromised and disabling retry controls.

---

## 3. Verification & Evidence (UPPR Rev 4.1)

- **E1 (Static Inspection & Type Safety):** Clean compilation under `npx tsc --noEmit` and ESLint.
- **E2 (Controlled Unit & Component Tests):** Created `src/tests/workflow/fc025-step-inspector.test.tsx` verifying:
  - Deep secret redaction in deeply nested payloads and arrays.
  - Accurate rendering of timing, attempts, resolved inputs, outputs, errors.
  - Drawer visibility, keyboard Escape lifecycle, and close handlers.
  - Irreversible action warning and retry confirmation gating.
