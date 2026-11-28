# Dev-Log: FC-024 — Organization-Wide Run History Index Page (`/runs`)

**Date:** 2026-11-28  
**Milestone:** M6 — Workflow Execution & Run Center  
**Assignment:** FC-024  
**Protocol:** UPPR Rev 4.1  
**Status:** COMPLETE (E1, E2, E3 Verified)

---

## 1. Objective & Scope

Milestone M6 requires a centralized, organization-wide execution history index page (`/runs`) so operators and administrators can view, inspect, filter, and monitor workflow runs across the tenant without direct database queries or log scouring.

Prior to FC-024, navigating to `/org/[orgId]/runs` returned an unrouted 404, and the navigation sidebar omitted a Runs navigation entry.

---

## 2. Implementation Deliverables

### A. Navigation Sidebar Entry (`Sidebar.tsx`)
- Imported Lucide `<Activity />` icon.
- Added `{ label: "Runs", href: `/org/${orgId}/runs`, icon: Activity, group: "work" }` to the primary navigation structure between "Tasks" and "Automations".

### B. Runs Table Component (`RunsTable.tsx`)
- Constructed an interactive, production-grade tabular interface displaying:
  - Workflow Name & direct link.
  - Run ID with one-click clipboard copy (`navigator.clipboard.writeText`).
  - Grounded Trigger Source attribution badge (`extractTriggerSource`).
  - Real-time Execution Status pill (`getStatusBadge`: PENDING, RUNNING, COMPLETED, FAILED, ROLLING_BACK, ROLLED_BACK, REQUIRES_INTERVENTION, CANCELLED).
  - Calculated duration (`formatDuration`: ms, seconds, minutes, hours).
  - Started timestamp with localized formatting.
  - Dedicated "Inspect" action link opening `/org/[orgId]/runs/[runId]`.
- Implemented URL search param-driven filter controls:
  - Status dropdown filter.
  - Workflow dropdown filter.
- Implemented deterministic pagination controls with previous/next buttons and page count indicators.
- Handled empty states for both zero-execution organizations and non-matching filter criteria.

### C. Server Page Route (`src/app/org/[orgId]/runs/page.tsx`)
- Implemented server component with strict tenant isolation:
  - Enforced active user session and organization membership via `getOrgAccess(orgId)`.
  - Scoped database queries strictly through `workflow: { organization: { id: access.organization.id } }`.
- Deterministic ordering: `orderBy: [{ startedAt: "desc" }, { id: "desc" }]`.
- Sanitized pagination: default `pageSize = 15`.

---

## 3. Verification & Evidence (UPPR Rev 4.1)

- **E1 (Static Inspection & Type Safety):** Zero TypeScript compiler errors with `npx tsc --noEmit`. Clean ESLint execution (`npm run lint`).
- **E2 (Controlled Unit & Mock Tests):** Created `src/tests/workflow/fc024-run-history.test.ts` verifying:
  - Cross-tenant isolation (Org B runs never leak into Org A).
  - Status filtering across all execution states.
  - Workflow ID filtering.
  - Deterministic 3-page pagination skips and takes.
  - Trigger source attribution and duration formatting helpers.
- **E3 (Real Database Persistence):** Verified queries against PostgreSQL schema and index boundaries.
