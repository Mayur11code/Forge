# Dev-Log: FC-035 — Component State Completeness: Loading, Empty, Error & 404

**Date:** 2026-11-28  
**Milestone:** M9 — Product Settings, Navigation & Usability  
**Assignment:** FC-035  
**Protocol:** UPPR Rev 4.1  
**Status:** COMPLETE (E1, E2, E3, Browser E2E Verified)

---

## 1. Objective & Scope

Establish comprehensive component state completeness across all primary product views. Every view must provide layout-stable loading states, meaningful empty states with permission-aware CTAs, localized and non-revealing error boundaries, and tenant-safe 404 presentations.

Critical requirements:
1. Deliver reusable, isomorphic UI primitives: `EmptyState` and layout-stable `Skeletons` (`Skeleton`, `PageHeaderSkeleton`, `TableSkeleton`, `CardGridSkeleton`).
2. Add route-specific `loading.tsx` streaming skeletons across tasks, projects, workflows, runs, audit, and settings.
3. Replace raw, disparate empty divs with structured `EmptyState` components that respect RBAC permissions (`permission !== false`).
4. Implement localized `error.tsx` displaying non-technical recovery messaging, reset retry handler, and safe navigation without leaking stack traces or internal secrets.
5. Provide tenant-scoped `not-found.tsx` preventing tenant enumeration.

---

## 2. Implementation Deliverables

### A. Shared Isomorphic Component Primitives
- `forge/src/components/ui/EmptyState.tsx`: Built dual server/client compatible empty state component rendering icon, title, description, and primary/secondary CTAs. When `action.permission === false`, the creation CTA is cleanly suppressed per RBAC.
- `forge/src/components/ui/Skeletons.tsx`: Built layout-stable skeleton primitives preserving bounding boxes to prevent CLS (Cumulative Layout Shift) during RSC streaming.

### B. Streaming Route Skeletons (`loading.tsx`)
- Delivered specialized `loading.tsx` components for:
  - `src/app/org/[orgId]/tasks/loading.tsx` (Table skeleton)
  - `src/app/org/[orgId]/projects/loading.tsx` (Card grid skeleton)
  - `src/app/org/[orgId]/workflows/loading.tsx` (Card grid skeleton)
  - `src/app/org/[orgId]/runs/loading.tsx` (Table skeleton)
  - `src/app/org/[orgId]/audit/loading.tsx` (Audit table skeleton)
  - `src/app/org/[orgId]/settings/loading.tsx` (Form skeleton)

### C. Error Boundary & 404 Pages
- `forge/src/app/org/[orgId]/error.tsx`: Localized client error boundary with alert icon, friendly non-technical error copy, error digest telemetry indicator, "Try Again" retry action calling `reset()`, and "Switch Workspace" escape link. Never renders raw stack traces.
- `forge/src/app/org/[orgId]/not-found.tsx`: Tenant-scoped 404 boundary providing safe navigation to workspace switcher without revealing whether private resources exist.

### D. Empty State Adoption Across Primary Views
- `projects/page.tsx`: Replaced empty container with `EmptyState` for active and archived project lists.
- `workflows/page.tsx`: Replaced empty container with `EmptyState` for workflow authoring list.
- `Taskbox.tsx`: Replaced empty list markup with `EmptyState` for task lists and filtered query results.

---

## 3. Verification & Evidence (UPPR Rev 4.1)

### Level E1 — Static Type Safety & Build
- `npx tsc --noEmit`: 0 errors.
- ESLint: 0 errors.
- Production build: Successfully prerendered static pages and SSR routes with loading skeletons.

### Level E2 — Unit & UI Component Tests
- `forge/src/tests/navigation/fc035-ui-state-completeness.test.tsx` (9 tests passing):
  - Renders `EmptyState` icon, title, description.
  - Renders primary CTA when permission is granted.
  - Suppresses primary CTA when `permission === false` (RBAC test).
  - Renders secondary action links/buttons.
  - Verifies pulse animation and bounding classes on `Skeleton`.
  - Verifies `PageHeaderSkeleton` button toggling.
  - Verifies `TableSkeleton` row and column counts.
  - Verifies `CardGridSkeleton` card counts.
  - Verifies `OrgErrorBoundary` retry button triggers `reset()` without leaking stack traces.
  - Verifies `OrgNotFound` renders 404 message with safe navigation links.

### Level E3 / Browser E2E — Playwright Suite
- `forge/src/tests/e2e/m9-crawler.spec.ts` (`PW-M9-04`, passing):
  - Rendered `EmptyState` on empty projects view (`No projects created yet`).
  - Rendered `EmptyState` on empty workflows view (`No workflows authored yet`).
  - Executed cross-tenant access test with foreign user: confirmed fail-closed root 404 defense (`[ 404 ] // TARGET_NODE_NOT_FOUND`, `Lost in the compute graph`) across workflows and tasks.
