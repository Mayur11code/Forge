# Phase 0 Read-Only Repository Audit: Milestone M9

**Date:** 2026-11-28  
**Protocol:** UPPR Rev 4.1  
**Milestone:** M9 — Product Settings, Navigation & Usability  
**Repository Branch:** `feat/m1-identity-and-latenight-landing`  
**HEAD SHA:** `40a23ee89b4aae8a8a50abb714b5c0fd7b4a4f6b`  
**Application Root:** `forge/`  
**Database Target:** Neon Serverless PostgreSQL (`ep-muddy-water-ah607io6-pooler.c-3.us-east-1.aws.neon.tech/neondb`)  
**Status:** COMPLETE (Phase 0 Read-Only Baseline Established)

---

## 1. Working-Tree Baseline & Pre-Existing Work Preservation

In accordance with UPPR Rev 4.1 non-negotiable rules, all pre-existing modified, staged, and untracked files from Milestones M0 through M8 are recorded and strictly preserved without reverts, resets, or discards:

### Modified Files (Preserved Baseline)
- `docs/product/PRODUCT_COMPLETION_TRACKER.md`
- `prisma/schema.prisma`
- `src/app/layout.tsx`
- `src/app/org/[orgId]/ai/page.tsx`
- `src/app/org/[orgId]/audit/page.tsx`
- `src/app/org/[orgId]/runs/[runId]/page.tsx`
- `src/app/page.tsx`
- `src/components/CustomCursor.tsx`
- `src/features/attachments/TaskAttachmentModalClient.tsx`
- `src/features/organizations/components/Sidebar.tsx`
- `src/features/organizations/components/WorkspaceContentShell.tsx`
- `src/features/organizations/components/workflow/WorkflowLiveViewer.tsx`
- `src/features/organizations/components/workflow/WorkflowRunDashboard.tsx`
- `src/lib/ai/agent/loop-runner.ts`
- `src/lib/ai/agent/orchestrator.ts`
- `src/lib/ai/agent/prompts/system-prompt.ts`
- `src/lib/ai/agent/session-service.ts`
- `src/lib/deletion/service.ts`
- `src/lib/tasks/create-task.ts`
- `src/lib/tasks/update-task.ts`
- `src/lib/workflow/execution/evaluator.ts`
- `src/tests/workflow/helpers/prisma-double.ts`

### M6, M7, and M8 Untracked Delivery Artifacts (Preserved Baseline)
- `prisma/migrations/20261128145450_m8_audit_notifications/`
- `prisma/migrations/20261128180000_m6_workflow_run_cancellation/`
- `src/app/actions/ai/`
- `src/app/actions/audit/`
- `src/app/actions/notifications/`
- `src/app/actions/workflows/operatorActions.ts`
- `src/app/org/[orgId]/runs/page.tsx`
- `src/features/audit/`
- `src/features/notifications/`
- `src/features/organizations/components/RunsTable.tsx`
- `src/features/organizations/components/ai/`
- `src/features/organizations/components/workflow/StepInspectorDrawer.tsx`
- `src/lib/ai/agent/services/context-retrieval.ts`
- `src/lib/audit/`
- `src/lib/notifications/`
- `src/tests/agent/`
- `src/tests/attachments/`
- `src/tests/audit/`
- `src/tests/e2e/m8-journeys.spec.ts`
- `src/tests/notifications/`
- `src/tests/workflow/`

### Test & Build Baseline
- `npx tsc --noEmit`: 0 errors.
- Unit/UI Test Suites (M8 baseline): 6 suites, 35 tests passing (100% green).
- Playwright E2E Suite (M8 baseline): 3/3 tests passing (`PW-M8-01`, `PW-M8-02`, `PW-M8-03`).

---

## 2. FC-033 — Commercial UX and Billing Audit

### 2.1 Inventory of Commercial / Razorpay Artifacts
1. **Frontend Components:**
   - `src/features/organizations/components/razerpay/upgrade.tsx`: Defines `UpgradeButton` loading checkout script `https://checkout.razorpay.com/v1/checkout.js` and calling `/api/razerpay/create-order`.
   - Inspection shows `UpgradeButton` is **not currently imported** in any live application page (`src/app/org/[orgId]/Tasks/page.tsx` previously had it removed or avoided).
   - Sidebar currently lacks an explicit "Team Preview" indicator to reassure users that all v1 features are unlocked without paywalls.
2. **Backend API Endpoints:**
   - `src/app/api/razerpay/create-order/route.ts`: Authenticates caller as org ADMIN and calls `razorpay.subscriptions.create`.
   - `src/app/api/webhooks/razerpay/route.ts`: Verifies HMAC signature (`x-razorpay-signature`) and updates org subscription status upon receiving webhook events.
3. **Environment Schemas:**
   - `src/lib/env/server.ts`: Validates `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_PLAN_ID`, `RAZORPAY_WEBHOOK_SECRET`.
4. **Security & Credential Vault Policies:**
   - `src/lib/security/vault/policy.ts`: Evaluates whether an organization requires BYOK credentials or can use platform fallback. Unsubscribed / free organizations currently evaluate to `allowPlatformFallback: false, requiresByok: true`.

### 2.2 Entitlement & Credential Reconciliation
- **The Forge Product Decision:** Release 1 operates as an unrestricted **Developer Edition / Team Preview**. Commercial billing is excluded from v1.
- **Security Boundary Preservation:** The AI credential-vault policy (`policy.ts`) enforces BYOK (Bring Your Own Key) for organizations without active platform billing. This prevents unauthorized draining or exposure of Forge platform API keys. Per mandate instructions: *Do not remove the credential-vault security policy just to eliminate billing UX. Do not silently grant every organization access to platform AI credentials.*
- **Safe Decommissioning Plan:**
  - Safely decommission `POST /api/razerpay/create-order`: Check authentication/authorization (401 for unauthenticated, 403 for non-admin) and return `410 Gone` with `{ error: "Commercial billing is decommissioned for Release 1 (Developer Edition / Team Preview)." }`. This prevents any user from creating real subscriptions while preserving authorization test guarantees.
  - Retain `src/app/api/webhooks/razerpay/route.ts` signature validation logic intact for historical audit verification and zero disruption to `error-disclosure-and-webhook.test.ts`.
  - Add a non-clickable, clean **Team Preview** badge in `Sidebar.tsx` and header navigation, communicating that the workspace is fully functional under Release 1 Developer Preview.
  - Decommission `upgrade.tsx` component to eliminate dead code and stale checkout script injection.

---

## 3. FC-034 — Navigation and Route Normalization Audit

### 3.1 Full Route Discovery Table

| Route Path | File Location | Purpose | Authorization | Current Status |
| :--- | :--- | :--- | :--- | :--- |
| `/` | `src/app/page.tsx` | Landing page | Public | Working |
| `/login` | `src/app/login/page.tsx` | Credentials login | Public | Working |
| `/signup` | `src/app/signup/page.tsx` | Self-service registration | Public | Working |
| `/invite/[token]` | `src/app/invite/[token]/page.tsx` | Accept team invitation | Public | Working |
| `/onboarding` | `src/app/onboarding/page.tsx` | Org onboarding flow | Authenticated | Working |
| `/select-org` | `src/app/select-org/page.tsx` | Organization selector | Authenticated | Working |
| `/router` | `src/app/router/page.tsx` | Routing hub | Authenticated | Working |
| `/org/[orgId]/dashboard` | `src/app/org/[orgId]/dashboard/page.tsx` | Org Dashboard | Member of org | Working |
| `/org/[orgId]/projects` | `src/app/org/[orgId]/projects/page.tsx` | Projects listing | Member of org | Working |
| `/org/[orgId]/projects/[projectId]` | `src/app/org/[orgId]/projects/[projectId]/page.tsx` | Project details & tasks | Member of org | Working |
| `/org/[orgId]/projects/[projectId]/tasks/[taskId]` | `.../tasks/[taskId]/page.tsx` | Task detail view | Member of org | Working |
| `/org/[orgId]/Tasks` | `src/app/org/[orgId]/Tasks/page.tsx` | Cross-project tasks | Member of org | **NEEDS NORMALIZATION: Uppercase directory** |
| `/org/[orgId]/workflows` | `src/app/org/[orgId]/workflows/page.tsx` | Workflows list | Member of org | Working |
| `/org/[orgId]/workflows/new` | `src/app/org/[orgId]/workflows/new/page.tsx` | Visual DAG Builder | Member of org | Working |
| `/org/[orgId]/workflows/[workflowId]` | `.../workflows/[workflowId]/page.tsx` | Workflow live editor | Member of org | Working |
| `/org/[orgId]/runs` | `src/app/org/[orgId]/runs/page.tsx` | Organization Run Center | Member of org | Working |
| `/org/[orgId]/runs/[runId]` | `src/app/org/[orgId]/runs/[runId]/page.tsx` | Run execution canvas | Member of org | Working |
| `/org/[orgId]/ai` | `src/app/org/[orgId]/ai/page.tsx` | AI Assistant Workspace | Member of org | Working |
| `/org/[orgId]/audit` | `src/app/org/[orgId]/audit/page.tsx` | Execution & Security Audit | Member of org | Working |
| `/org/[orgId]/members` | `src/app/org/[orgId]/members/page.tsx` | Member management & RBAC | Member of org | Working |
| `/org/[orgId]/settings` | `src/app/org/[orgId]/settings/page.tsx` | Org settings & BYOK vault | Member of org | Working |
| `/org/[orgId]/user/profile` | `src/app/org/[orgId]/user/profile/page.tsx` | User profile settings | Authenticated | Working |

### 3.2 Canonical Routing & Casing Normalization Plan
- **Primary Defect:** `src/app/org/[orgId]/Tasks` uses an uppercase `Tasks` path. On Linux / CI environments, `/tasks` produces a 404.
- **Normalization Plan:**
  1. Move canonical task list page to lowercase `src/app/org/[orgId]/tasks/page.tsx`.
  2. Implement backwards-compatible redirect at `src/app/org/[orgId]/Tasks/page.tsx` that redirects HTTP 307 / 308 to `/org/[orgId]/tasks` preserving all query parameters (`query`, `status`, `priority`, `assignee`, `filter`, `page`).
  3. Update `Sidebar.tsx` navigation link from `/org/${orgId}/Tasks` to canonical lowercase `/org/${orgId}/tasks`.
  4. Update internal links in `WorkspaceContentShell.tsx`, `TaskCard.tsx`, and notification actions to canonical lowercase `/tasks`.

---

## 4. FC-035 — Component State Completeness Audit

### 4.1 Route-by-Route State Matrix

| Route Segment | Loading (`loading.tsx`) | Empty State | Error Boundary (`error.tsx`) | Not Found (`not-found.tsx`) |
| :--- | :---: | :---: | :---: | :---: |
| `/org/[orgId]/dashboard` | Missing | Missing | Missing | Missing (falls back to global) |
| `/org/[orgId]/projects` | Missing | Partial | Missing | Missing |
| `/org/[orgId]/tasks` | Missing | Handled in `TaskBox` | Missing | Missing |
| `/org/[orgId]/workflows` | Missing | Handled in page | Missing | Missing |
| `/org/[orgId]/runs` | Missing | Handled in `RunsTable` | Missing | Missing |
| `/org/[orgId]/ai` | Handled via drawer | Handled in chat | Missing | Missing |
| `/org/[orgId]/audit` | Handled in table | Handled in table | Missing | Missing |
| `/org/[orgId]/members` | Missing | N/A (always has admin) | Missing | Missing |
| `/org/[orgId]/settings` | Missing | N/A | Missing | Missing |

### 4.2 State Completeness Plan
1. **Shared State Components:**
   - Create reusable `src/components/ui/EmptyState.tsx` providing consistent illustration, title, description, and permission-aware CTA button.
   - Create reusable layout-stable skeleton primitives (`CardSkeleton`, `TableSkeleton`, `HeaderSkeleton`).
2. **Route-Specific Loading Boundaries:**
   - Add `loading.tsx` to `/org/[orgId]/tasks`, `/org/[orgId]/projects`, `/org/[orgId]/workflows`, `/org/[orgId]/runs`, `/org/[orgId]/dashboard`, and `/org/[orgId]/settings`.
3. **Route-Specific Error Boundaries:**
   - Add localized `error.tsx` to `/org/[orgId]/` providing helpful error explanations and `reset()` retry controls without leaking stack traces.
4. **Tenant-Scoped Not-Found Boundaries:**
   - Add `not-found.tsx` to `/org/[orgId]/` displaying a clean "Organization or Resource Not Found" card with safe navigation back to `/select-org` or `/`.

---

## 5. Automated Verification Plan (UPPR Rev 4.1)

1. **Level E1:** Static typecheck (`npx tsc --noEmit`) and ESLint exit code 0.
2. **Level E2:**
   - Unit tests for `EmptyState` component.
   - Route normalization unit tests verifying uppercase `/Tasks` redirects to `/tasks` with preserved query parameters.
   - Decommissioned `/api/razerpay/create-order` endpoint unit test verifying `410 Gone`.
3. **Browser E2E (Playwright Navigation Crawler):**
   - Author `src/tests/e2e/m9-crawler.spec.ts` traversing all 9 primary sidebar destinations, validating status 200, verifying canonical URL casing, verifying absence of Upgrade buttons, verifying the Team Preview badge, testing loading/empty states, and confirming cross-tenant 404 boundaries.

---

**Audit Conclusion:** Phase 0 audit complete. Baseline verified. Ready to proceed to Step 2 (FC-033 Decommissioning).
