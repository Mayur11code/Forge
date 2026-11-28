# Dev Log: FC-038 — Release 1 Documentation, User Guide & Truthful Feature Catalog

**Date:** 2026-11-28  
**Protocol:** UPPR Rev 4.1  
**Milestone:** M10  
**Assignment:** FC-038  
**Status:** VERIFIED (Complete Release Documentation Delivered)  
**Evidence Level:** E3 (Documentation verified against actual runtime code, routes, and tests)  

---

## 1. What Was Inspected
- Root `README.md` and application `forge/README.md`.
- Historical documentation discrepancies, dead-end route claims, and stale commercial badges.
- All 15 core operator workflows across the application UI (`/signup`, `/onboarding`, `/select-org`, `/projects`, `/tasks`, `/workflows`, `/runs`, `/ai`, `/audit`, `/members`, `/settings`).
- Truthful status of deferred integrations (Google OAuth, Resend live email delivery) and decommissioned features (Razorpay commercial checkout).

---

## 2. What Was Changed
1. **Authored Comprehensive Operator User Guide (`forge/docs/user-guide.md`):**
   - Detailed 15 concrete, reproducible operator workflows with exact routes, UI controls, and system state transitions:
     1. Account registration and first-time organization onboarding
     2. Workspace switching and multi-organization navigation
     3. Project creation and management
     4. Task creation, status updates, and priority tagging
     5. Markdown task descriptions and team discussion comments
     6. File attachment uploads and secure transactional deletion
     7. Team member invitations and RBAC role assignment
     8. Visual DAG workflow authoring on React Flow canvas
     9. Workflow action configuration and version pinning
     10. Zero-write workflow testing and dry-run simulation
     11. Workflow publication and canonical definition hashing
     12. Inspecting workflow execution history and step run diagnostics
     13. Conversational AI work assistant and proposal review
     14. Organization security and execution audit log inspection
     15. In-app notification feed review and preference configuration
   - Included truthful feature boundaries table documenting active, deferred, and decommissioned subsystems.
2. **Synchronized Application Root README (`forge/README.md`):**
   - Updated quickstart instructions with `npm run seed:demo`, `$env:SEED_PASSWORD`, and clear prerequisites.
   - Linked to `docs/user-guide.md`, `docs/demo-script.md`, `docs/product/verification-record.md`, and `docs/product/PRODUCT_COMPLETION_TRACKER.md`.
   - Updated quality gate commands and documented truthful Release 1 status.
3. **Reconciled Root Repository README (`README.md`):**
   - Removed broken Razorpay commercial badge and updated to Developer Preview indicator.
   - Updated database migration and seeding instructions.
   - Replaced stale limitations (removed claims that `/members` is mock data, removed claims that `/onboarding` and `/select-org` are dead-ends, removed `/Tasks` casing issue).
   - Documented M8, M9, and M10 milestones in production hardening record.
   - Added documentation links for Release 1 acceptance deliverables.

---

## 3. Files Changed
- `docs/user-guide.md` (created comprehensive 15-workflow user guide)
- `forge/README.md` (updated application root README)
- `README.md` (reconciled root repository README)
- `docs/dev-log/2026-11-28-m10-fc038-release-documentation.md` (this dev log)

---

## 4. Invariants Preserved
- **Truthful Delivery:** Zero misleading claims regarding unimplemented features. Decommissioned features (Razorpay) and deferred features (Resend SMTP, Google OAuth) are explicitly identified with documented rationale.
- **Accurate Route Specifications:** All referenced routes and controls exist and are covered by automated Playwright acceptance tests.

---

## 5. Next Step
Proceed to Final Milestone Exit Gate: Author M10 Release 1 Acceptance Audit, update the Product Completion Tracker, and present the final M10 completion report with owner acceptance checklist.
