# Dev-Log: FC-033 — Decommission Broken Razorpay Checkout & Reset Commercial UX

**Date:** 2026-11-28  
**Milestone:** M9 — Product Settings, Navigation & Usability  
**Assignment:** FC-033  
**Protocol:** UPPR Rev 4.1  
**Status:** COMPLETE (E1, E2, E3, Browser E2E Verified)

---

## 1. Objective & Scope

Eliminate commercial UX deception and decommission the non-functional Razorpay checkout flow. Under product mandate, Forge operates in Release 1 as an unrestricted Developer Edition / Team Preview without commercial checkout paywalls.

Critical requirements:
1. Decommission `POST /api/razerpay/create-order` without weakening tenant authentication or ADMIN authorization. Return HTTP 410 Gone with informative message indicating commercial billing exclusion.
2. Remove all `UpgradeButton`, "Upgrade to Pro", and Razorpay checkout scripts from navigation, dashboard, tasks, projects, and settings.
3. Replace deceptive billing prompts with honest "Team Preview" / "Developer Edition" indicators in the workspace dock and header.
4. Strictly preserve the AI credential vault security policy (`resolveOrganizationAiPolicy`) — BYOK requirements remain enforced for free/unsubscribed organizations to prevent platform credential leakage.

---

## 2. Implementation Deliverables

### A. Authoritative Route Decommissioning (`forge/src/app/api/razerpay/create-order/route.ts`)
- Preserved Session S2 authentication (`auth()`) and organization `ADMIN` role checks.
- Removed live Razorpay SDK order creation.
- Returns explicit `410 Gone` with payload:
  `{ error: "Commercial billing and checkout are decommissioned for Release 1. Forge operates in unrestricted Developer Edition / Team Preview.", decommissioned: true }`.
- Preserved historical billing tables in Prisma schema without destructive alterations.

### B. Client Upgrade Stubbing (`forge/src/features/organizations/components/razerpay/upgrade.tsx`)
- Replaced the previous `UpgradeButton` component with a clean no-op stub that returns `null`.
- Completely removed injection of `checkout.razorpay.com/v1/checkout.js` into client DOM.

### C. Team Preview Identity Indicators
- `forge/src/features/organizations/components/Sidebar.tsx`: Added `data-testid="team-preview-badge"` badge in global navigation dock displaying "V1" with tooltip `"Team Preview Developer Edition · All v1 features unlocked"`.
- `forge/src/features/organizations/components/WorkspaceContentShell.tsx`: Added `data-testid="header-team-preview"` badge displaying emerald status indicator and "Team Preview".

### D. Security Invariant Protection
- Preserved `resolveOrganizationAiPolicy` in `forge/src/lib/security/vault/policy.ts`. Free/unsubscribed organizations continue to evaluate to `requiresByok: true, allowPlatformFallback: false`, ensuring secret isolation remains intact.

---

## 3. Verification & Evidence (UPPR Rev 4.1)

### Level E1 — Static Type Safety & Build
- `npx tsc --noEmit`: 0 errors.
- ESLint: 0 errors.

### Level E2 — Unit & Integration Tests
- `forge/src/tests/navigation/fc033-commercial-decommission.test.ts` (6 tests passing):
  - Invariant 1: Unauthenticated request returns 401 Unauthorized.
  - Invariant 2: Non-member/insufficient privilege returns 404/403.
  - Invariant 3: Authenticated ADMIN receives 410 Gone with decommissioned metadata.
  - Invariant 4: Razorpay SDK createOrder is never invoked.
  - Invariant 5: UpgradeButton renders `null` without loading external checkout script.
  - Invariant 6: AI vault policy maintains BYOK requirement for free/unsubscribed orgs.
- `forge/src/tests/security/http-route-authz.test.ts`:
  - Verified route authorization tests assert 410 Gone for `/api/razerpay/create-order`.

### Level E3 / Browser E2E — Playwright Suite
- `forge/src/tests/e2e/m9-crawler.spec.ts` (`PW-M9-03`, passing):
  - Traversed `/org/[orgId]/tasks`, `/org/[orgId]/dashboard`, `/org/[orgId]/projects`, `/org/[orgId]/settings`.
  - Confirmed 0 "Upgrade to Pro" or "Upgrade" CTA buttons in DOM.
  - Confirmed 0 Razorpay checkout script tags loaded in DOM.
  - Confirmed visibility of `header-team-preview` and `team-preview-badge`.
