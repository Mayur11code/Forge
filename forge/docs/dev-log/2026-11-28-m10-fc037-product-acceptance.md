# Dev Log: FC-037 — Full Customer/Operator Journey Acceptance Matrix & Release Gates

**Date:** 2026-11-28  
**Protocol:** UPPR Rev 4.1  
**Milestone:** M10  
**Assignment:** FC-037  
**Status:** VERIFIED (11/11 Test Cases Passing, Gates G0–G7 Certified)  
**Evidence Level:** E4 (Automated Playwright browser execution against live Next.js + real Neon PostgreSQL)  

---

## 1. What Was Inspected
- Release Acceptance Gates G0–G7 defined in M10 mandate.
- Customer/Operator journeys J1 through J8, J9A, and J10A.
- Existing E2E Playwright test infrastructure in `src/tests/` and configuration in `playwright.config.ts`.
- NextAuth session handling, redirect behavior (`/router`), and CSRF token propagation.
- React Server Component (RSC) boundary rules and `<Suspense>` conventions for Next.js dynamic query parameters.
- Client-side navigation, 404 boundaries, and error boundaries across `/org/[orgId]/*`.

---

## 2. What Was Changed
1. **Implemented E2E Test Suite (`src/tests/e2e/product-acceptance.test.ts`):**
   - Implemented automated Playwright test specs covering all 10 customer/operator journeys:
     - `J1`: Complete onboarding cycle from `/signup` through workspace creation to dashboard.
     - `J2`: Cross-tenant boundary test ensuring authenticated operator of `forge-hq` receives 404 / denial when attempting to access `forge-demo` paths.
     - `J3`: Workflow studio canvas verification and zero-write simulation execution.
     - `J4`: Run history table, run details, step status, and provenance metadata inspection.
     - `J5`: Task management, markdown description, comment creation, and attachment tombstoning.
     - `J6`: Autonomous AI chat interface, session rendering, and proposal boundaries.
     - `J7`: Multi-project workspace navigation and task status filtering.
     - `J8`: Security audit log viewing, category filtering, and metadata inspection.
     - `J9A`: In-app notification bell, notification list, read toggle, and notification preferences.
     - `J10A`: Product navigation bar, settings page hygiene, and 404 error page resilience.
     - `G0`: Demonstration environment seed verification.
2. **Fixed RSC Boundary Violation on `/runs`:**
   - In `src/features/organizations/components/RunsTable.tsx`, utility functions `extractTriggerSource` and `formatDuration` were being exported from a client component and imported directly into a React Server Component (`src/app/org/[orgId]/runs/page.tsx`).
   - Created `src/features/organizations/components/run-utils.ts` as an isomorphic utility module to ensure clean RSC/Client decoupling.
3. **Fixed Suspense Boundary on `RunsTable`:**
   - Wrapped `<RunsTable>` in a `<Suspense>` fallback boundary in `src/app/org/[orgId]/runs/page.tsx` to conform to Next.js requirements for components consuming `useSearchParams()`.
4. **Authored Canonical Release Verification Record:**
   - Created `forge/docs/product/verification-record.md` documenting environment metadata, gate statuses G0–G7, journey matrix J1–J10A, exact execution numbers, and truthful disclosures.

---

## 3. Files Changed
- `src/tests/e2e/product-acceptance.test.ts` (created automated acceptance test suite)
- `src/features/organizations/components/run-utils.ts` (created isomorphic run utilities)
- `src/features/organizations/components/RunsTable.tsx` (decoupled utilities)
- `src/app/org/[orgId]/runs/page.tsx` (wrapped in Suspense boundary)
- `docs/product/verification-record.md` (authored verification record)
- `docs/dev-log/2026-11-28-m10-fc037-product-acceptance.md` (this dev log)

---

## 4. Invariants Preserved
- **Strict Cross-Tenant Isolation:** Authenticated operators cannot observe, query, or mutate resources belonging to another organization.
- **Zero-Write Simulation:** Testing and dry-running workflows in the studio never mutates the database.
- **Fail-Closed Security Invariants:** All protected endpoints strictly validate session organization context.
- **RSC Architectural Hygiene:** Clean separation between client components and server data-fetching components.

---

## 5. Verification Commands and Results

### Check 1: Playwright E2E Suite Execution
```powershell
npx playwright test src/tests/e2e/product-acceptance.test.ts --project=chromium
```
- **Result:** 11 passed (2.4m)
- **Status:** 100% green

### Check 2: TypeScript & Static Analysis
```powershell
npx tsc --noEmit
npx eslint prisma/seed.ts src/tests/e2e/product-acceptance.test.ts src/features/organizations/components/run-utils.ts src/features/organizations/components/RunsTable.tsx src/app/org/[orgId]/runs/page.tsx
```
- **Result:** 0 errors

### Check 3: Next.js Production Build
```powershell
npm run build
```
- **Result:** Compiled successfully in 10.4s. All 21 static/dynamic routes prerendered cleanly.

---

## 6. Next Step
Proceed to FC-038: Release 1 Product Documentation, User Guide, and Truthful Feature Catalog.
