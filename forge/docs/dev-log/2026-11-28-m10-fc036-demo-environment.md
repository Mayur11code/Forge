# Dev Log: FC-036 — Seeded Demonstration Organization & Walkthrough Script

**Date:** 2026-11-28  
**Protocol:** UPPR Rev 4.1  
**Milestone:** M10  
**Assignment:** FC-036  
**Status:** VERIFIED (Implementation Complete & Seed Idempotency Proven)  
**Evidence Level:** E3 (Real PostgreSQL database execution and persisted-state verification)  

---

## 1. What Was Inspected
- Canonical Prisma seed configuration in `prisma/seed.ts` and `package.json`.
- Credential resolution architecture in `src/lib/security/seed-password.ts`.
- Workflow compilation and canonical hashing mechanics in `src/lib/workflow/graph-ui/compiler.ts` and `src/lib/workflow/validation/canonical-hash.ts`.
- Database schema invariants, specifically `WorkflowVersion` immutability database triggers (`WorkflowVersion rows are immutable and cannot be modified after publication`).
- Action capability catalog and requirements for `task.create`, `task.update`, `comment.create`, and `report.generate`.
- Audit log and notification feed data models (`ExecutionAuditLog`, `SecurityAuditEvent`, `Notification`, `NotificationPreference`).

---

## 2. What Was Changed
1. **Enhanced `prisma/seed.ts`:**
   - Seeded deterministic demo user: `demo@forge.com` (`name: "Demo Lead"`, secure bcrypt password).
   - Seeded deterministic demonstration organization: `slug: "forge-demo"`, `name: "Forge Demonstration Workspace"`.
   - Seeded memberships: `demo@forge.com` (`ADMIN`), `member@forge.com` (`MEMBER`).
   - Seeded 2 distinct demonstration projects:
     - *"Core Infrastructure & Engine"*
     - *"Customer Experience Pipeline"*
   - Seeded 8 diverse tasks spanning all 4 statuses (`TODO`, `IN_PROGRESS`, `DONE`, `BLOCKED`) and priorities (`LOW`, `MEDIUM`, `HIGH`) with varied assignees (`demo@forge.com`, `member@forge.com`, unassigned), rich descriptions, comments, and attachments.
   - Seeded 2 valid, published, immutable workflows using actual action registry and DAG schemas:
     - Workflow 1: *"Automated Task Triage & Alert Pipeline"* (`task.created` &rarr; `task.update` &rarr; `comment.create`).
     - Workflow 2: *"Daily Progress Digest Pipeline"* (`task.updated` &rarr; `report.generate` &rarr; `comment.create`).
     - Generated canonical definition hashes (`computeWorkflowDefinitionHash`) and published version 1 for each.
   - Seeded demonstration run history with explicit fixture provenance metadata (`WorkflowRun` status `COMPLETED`, `StepRun` status `SUCCESS`, linked `ExecutionAuditLog` diagnostic records).
   - Seeded user notification preferences and actionable notifications in `Notification`.
   - Seeded security audit events in `SecurityAuditEvent`.
   - Addressed PostgreSQL immutability trigger by ensuring `findUnique` check before attempting creation on `WorkflowVersion`, preventing illegal updates on published versions during seed reruns.
2. **Added Script in `package.json`:**
   - Added `"seed:demo": "npx tsx prisma/seed.ts"`.
3. **Authored Demonstrator Script:**
   - Created `forge/docs/demo-script.md` providing an exact 3–5 minute step-by-step walkthrough covering authentication, work management, visual workflow simulation, run diagnostics, AI assistant interaction, security audit logs, and notification feeds.

---

## 3. Files Changed
- `prisma/seed.ts` (enhanced with demo environment)
- `package.json` (added `"seed:demo"` script)
- `docs/demo-script.md` (authored reproducible 3-5 min evaluation script)
- `docs/dev-log/2026-11-28-m10-fc036-demo-environment.md` (this log)

---

## 4. Invariants Preserved
- **Immutability of Published Workflow Versions:** Respected PostgreSQL DB trigger enforcing that published `WorkflowVersion` records cannot be updated.
- **Fail-Closed Seed Credential:** Password resolution via `resolveSeedPassword()` fails closed without explicit `SEED_PASSWORD` or `ALLOW_INSECURE_SEED=true`.
- **Zero Destructive Deletes:** No global `deleteMany`, `truncate`, or data deletion across other organizations (`forge-hq`, `other-org`).
- **Strict Idempotency:** Rerunning the seed multiple times produces identical state without duplicate records or errors.
- **Tenant Scoping:** All seeded demo data is strictly foreign-keyed to `forge-demo`.

---

## 5. Verification Commands and Results

### Check 1: Seed Execution & Idempotency
```powershell
$env:SEED_PASSWORD="ForgeDemoSeed123!"; npm run seed:demo
# Exit Code: 0
# Result: Forge seed complete! (All accounts, orgs, projects, tasks, workflows, and runs created)

$env:SEED_PASSWORD="ForgeDemoSeed123!"; npm run seed:demo
# Exit Code: 0
# Result: Strictly idempotent run with zero duplicate key or trigger violations
```

### Check 2: Database Resource Count & Diversity Verification
Executed query against live Neon PostgreSQL database:
- `forge-demo` organization verified.
- Members: `demo@forge.com` (ADMIN), `member@forge.com` (MEMBER).
- Projects count: 2.
- Tasks count: 8 (Statuses: `TODO`, `DONE`, `IN_PROGRESS`, `BLOCKED`; Priorities: `LOW`, `MEDIUM`, `HIGH`).
- Workflows count: 2 (both active, version 1 published with canonical hash).
- Runs count: 2 (both COMPLETED with 2 step runs and provenance tag `DEMONSTRATION_FIXTURE`).

---

## 6. Known Limitations
- Resend live email delivery is deferred pending custom DNS verification as approved in M1 (FC-006). The demo script uses in-app notifications and task collaboration feeds.
- Vector pruning on file deletion is performed in database via immediate tombstoning; external Pinecone index cleanup is batched via outbox worker.

---

## 7. Next Step
Proceed to Phase 2: FC-037 — Full Customer/Operator Journey Acceptance Matrix (J1–J8, J9A, J10A) and Dynamic Release Acceptance Gates (G0–G7).
