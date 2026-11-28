# Dev-Log: FC-034 — Navigation Audit, Dead-End Elimination & Route Normalization

**Date:** 2026-11-28  
**Milestone:** M9 — Product Settings, Navigation & Usability  
**Assignment:** FC-034  
**Protocol:** UPPR Rev 4.1  
**Status:** COMPLETE (E1, E2, E3, Browser E2E Verified)

---

## 1. Objective & Scope

Audit application navigation, eliminate dead ends, and enforce route normalization across all primary workspace destinations.

Critical requirements:
1. Normalize `/org/[orgId]/Tasks` to canonical lowercase `/org/[orgId]/tasks`.
2. Implement permanent 308 redirect from legacy uppercase `/Tasks` and nested subpaths `/Tasks/*` to lowercase `/tasks`, strictly preserving query parameters (e.g. `?filter=DONE&page=2`).
3. Guarantee that route normalization does not cause infinite redirect loops in Next.js router.
4. Audit all 9 primary sidebar navigation destinations (`Dashboard`, `Projects`, `Tasks`, `Workflows`, `Runs`, `AI Assistant`, `Audit Logs`, `Members`, `Settings`), ensuring active state tracking, valid links, and fail-closed tenant boundary protection.

---

## 2. Implementation Deliverables

### A. Case Normalization & Filesystem Alignment
- Normalized directory structure from `src/app/org/[orgId]/Tasks` to `src/app/org/[orgId]/tasks` via git tracking to guarantee Linux CI and Vercel compatibility.
- Updated `Sidebar.tsx` navigation link from `/org/${orgId}/Tasks` to canonical lowercase `/org/${orgId}/tasks`.

### B. High-Precision Middleware Case Redirection (`forge/src/middleware.ts`)
- Next.js compiles `redirects()` in `next.config.ts` using case-insensitive RegExp (`/i`), which causes infinite 308 redirect loops when redirecting between paths differing only in case (`/Tasks` -> `/tasks`).
- Replaced ambiguous config-level redirection with strict case-sensitive normalization in Next.js Edge Middleware:
  ```ts
  if (pathname.includes("/Tasks")) {
    const newUrl = req.nextUrl.clone();
    newUrl.pathname = pathname.replace(/\/Tasks(?=\/|$)/, "/tasks");
    return NextResponse.redirect(newUrl, 308);
  }
  ```
- Guaranteed 308 permanent redirect status and full preservation of search parameters and subpaths without self-redirect loops.

### C. Sidebar Navigation Integrity (`forge/src/features/organizations/components/Sidebar.tsx`)
- Verified all 9 primary destinations map cleanly to active routes:
  1. `Dashboard` -> `/org/[orgId]/dashboard`
  2. `Projects` -> `/org/[orgId]/projects`
  3. `Tasks` -> `/org/[orgId]/tasks`
  4. `Workflow` -> `/org/[orgId]/workflows`
  5. `Runs` -> `/org/[orgId]/runs`
  6. `AI Assistant` -> `/org/[orgId]/ai`
  7. `Audit Logs` -> `/org/[orgId]/audit`
  8. `Members` -> `/org/[orgId]/members`
  9. `Settings` -> `/org/[orgId]/settings`

### D. Fail-Closed Tenant Boundary Enforcement
- Fixed legacy HTTP 200 "Unauthorized" div leaks in workflow routes (`workflows/page.tsx`, `workflows/[workflowId]/page.tsx`, `workflows/new/page.tsx`).
- Calls standard `notFound()` when caller lacks tenant access, triggering root 404 security boundaries.

---

## 3. Verification & Evidence (UPPR Rev 4.1)

### Level E1 — Static Type Safety & Build
- `npx tsc --noEmit`: 0 errors.
- ESLint: 0 errors.
- Production build (`next build`): All 9 organization routes successfully compiled and rendered.

### Level E2 — Unit & Integration Tests
- `forge/src/tests/navigation/fc034-route-normalization.test.ts` (5 tests passing):
  - Normalizes `/org/:orgId/Tasks` to `/org/:orgId/tasks` with 308 semantics.
  - Preserves query parameters during redirection (`?filter=DONE&page=3`).
  - Handles nested subpaths (`/Tasks/task_123` -> `/tasks/task_123`).
  - Prevents infinite loops when path is already lowercase `/tasks`.
  - Audits Sidebar source to confirm all 9 canonical routes and absence of uppercase `/Tasks`.

### Level E3 / Browser E2E — Playwright Suite
- `forge/src/tests/e2e/m9-crawler.spec.ts` (`PW-M9-01`, `PW-M9-02`, passing):
  - `PW-M9-01`: Traversed all 9 sidebar routes in headless Chromium; verified HTTP 200, lowercase paths, and zero uncaught error boundaries.
  - `PW-M9-02`: Requested `/org/[orgId]/Tasks?filter=IN_PROGRESS&page=2`; confirmed immediate 308 redirect to `/org/[orgId]/tasks?filter=IN_PROGRESS&page=2` with intact search parameters.
