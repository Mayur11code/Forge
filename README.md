<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/hero-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="./.github/assets/hero-light.svg">
    <img alt="engineered forge — multi-tenant DAG workflow orchestration engine" src="./.github/assets/hero-dark.svg" width="880">
  </picture>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.4-000?logo=next.js&style=for-the-badge" alt="Next.js 16.4" />
  <img src="https://img.shields.io/badge/React-19-000?logo=react&style=for-the-badge" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-000?logo=typescript&style=for-the-badge" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/PostgreSQL-Prisma%207-000?logo=postgresql&style=for-the-badge" alt="PostgreSQL with Prisma 7" />
  <img src="https://img.shields.io/badge/Zod-4-000?logo=zod&style=for-the-badge" alt="Zod 4" />
  <img src="https://img.shields.io/badge/Auth.js-000?logo=authjs&style=for-the-badge" alt="Auth.js" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/QStash-event%20bus-000?logo=upstash&style=for-the-badge" alt="QStash event bus" />
  <img src="https://img.shields.io/badge/Redis-Upstash-000?logo=redis&style=for-the-badge" alt="Upstash Redis" />
  <img src="https://img.shields.io/badge/Pusher-realtime-000?logo=pusher&style=for-the-badge" alt="Pusher realtime" />
  <img src="https://img.shields.io/badge/React%20Flow-DAG%20canvas-000?logo=react&style=for-the-badge" alt="React Flow DAG canvas" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Gemini-LLM%20%2B%20embeddings-000?logo=googlegemini&style=for-the-badge" alt="Google Gemini" />
  <img src="https://img.shields.io/badge/Pinecone-vector-000?logo=pinecone&style=for-the-badge" alt="Pinecone" />
  <img src="https://img.shields.io/badge/UploadThing-storage-000?style=for-the-badge" alt="UploadThing" />
  <img src="https://img.shields.io/badge/Resend-email-000?logo=resend&style=for-the-badge" alt="Resend" />
  <img src="https://img.shields.io/badge/Edition-Developer%20Preview-000?style=for-the-badge" alt="Developer Preview" />
  <img src="https://img.shields.io/badge/Jest-2%2C318%20tests-000?logo=jest&style=for-the-badge" alt="Jest, 2,318 tests (165 suites)" />
</p>

---

This is not a CRUD demo. It is a multi-tenant SaaS platform where the interesting
work lives in the parts that are usually hand-waved: a **durable DAG workflow
engine** with forward retry and saga backward-compensation, transactional outboxes
that prevent state-queue divergence, an **AI agent runtime** whose proposals are
enforced and confirmed rather than trusted, and a **tenant boundary** that holds on
every write path including model-generated mutations.

The thesis is narrow and deliberate:

> **An LLM proposes. The backend disposes.**
> Organization identity is never taken from model output, and no tool invocation
> bypasses the same authorization the UI uses.

Everything below is described as it is implemented — including the parts that
do not work yet. See [Status & Known Limitations](#status--known-limitations)
and the authoritative [Product Completion Tracker](forge/docs/product/PRODUCT_COMPLETION_TRACKER.md).

---

## the four hard parts

<table>
<tr><td width="25%" valign="top">

**durable DAG execution & saga compensation**

A React Flow canvas compiles to a validated graph with semantic action version pinning (`@1.0.0`). The evaluator advances one node at a time via a transactional outbox and signed QStash deliveries. Step failures trigger deterministic saga rollbacks (`ROLLING_BACK` &rarr; `ROLLED_BACK`) with idempotent action compensation.

- transactional workflow outbox (`WorkflowOutbox`) enclosing `StepRun` transitions and dispatch intent in a single DB transaction
- CAS batch claiming, lease token fencing, and colon-free SHA-256 deduplication
- compare-and-set context merge with an optimistic `contextVersion`
- 5s distributed Redis run lock with heartbeat to serialize deliveries
- forward retry (`MAX_RETRIES = 3`) before falling back into backward saga compensation
- exclusive compensation claim leases (`compensationClaimedBy`, `compensationClaimExpiresAt`)
- safe task reversal (`createTaskAction.compensate()`) with row-level `FOR UPDATE` locking and cascade protection
- immutable workflow definition contract (`definitionSnapshot`, canonical SHA-256 `definitionHash`) captured under `SELECT ... FOR SHARE` row locks and enforced by PostgreSQL BEFORE UPDATE triggers
- per-step `ExecutionAuditLog` with structured receipts

</td><td width="25%" valign="top">

**the agent is not trusted**

Bounded Gemini loops over task and workflow tools. Write tools do not execute on model authority — they are proposed, parked, and require human confirmation with an expiry. The runtime holds itself to invariants that are tested rather than asserted.

- transactional agent outbox (`AgentOutboxEvent`), so a commit and its publish cannot diverge
- Redis locks + heartbeats around session execution
- idempotency keys and exponential backoff on the outbox
- a reaper that closes abandoned sessions with a recorded terminal reason
- a persisted `promptVersion`, so a prompt change cannot corrupt live sessions
- workflow proposal compiler, reference validator, and materialization with execution handoff

</td><td width="25%" valign="top">

**tenancy that holds on write paths**

`getOrgAccess` is the single tenant boundary, used at every call site that resolves a user-supplied identifier. It returns a *trusted* `{ organization, membership, userId }` — the org is loaded from the slug and re-checked, never read out of the request.

- `ADMIN` / `MANAGER` / `MEMBER` RBAC, enforced per action
- canonical write helpers that re-resolve project, task, and assignee against the trusted org id
- per-organization Pinecone namespaces as defense in depth
- tenancy enforced *inside* queries for run views and Pusher channel authorizations (`private-agent-*`, `private-org-*`, `private-workflow-*`)

</td><td width="25%" valign="top">

**durable vector lifecycle & storage cleanup**

Dual-table generation state and transactional outboxes (UPPR Rev 4.1 / Phase B) prevent RAG index corruption and stale retrieval.

- dual-table generation state (`VectorEntityHead`, `VectorGeneration`) tracking active vs staging generations
- transactional mutation outbox (`VectorOutboxEvent`) committed in the same database transaction as task and attachment writes
- distributed worker pipeline with crash-safe `EventLog` leases and cross-delivery deduplication
- physical Pinecone readback verification before activating new generations
- atomic domain deletion service (`deleteTaskTransactionally`, `deleteAttachmentTransactionally`) with `DomainOutboxEvent` for asynchronous storage and vector cleanup

</td></tr>
</table>

---

## architecture

Two delivery surfaces sit behind the bus. Status codes are load-bearing: a `2xx`
from `/api/workflow` means the work is done **or durably scheduled**, and
nothing else.

```mermaid
flowchart TB
    subgraph client["browser"]
        canvas["React Flow canvas<br/>nodes + edges"]
        runs["run viewer"]
        agentui["agent client"]
    end

    subgraph app["next.js app router"]
        mw["middleware<br/>session gate only"]
        actions["server actions<br/>getOrgAccess + RBAC"]
        apiroutes["api routes<br/>authenticate individually"]
        write["canonical writes & deletions<br/>lib/tasks/* · lib/deletion/*"]
    end

    subgraph bus["async backbone & outboxes"]
        woutbox[("WorkflowOutbox<br/>atomic dispatch")]
        aoutbox[("AgentOutbox<br/>idempotent events")]
        voutbox[("Vector & Domain Outbox<br/>generation sync & cleanup")]
        qstash["QStash<br/>signed queue bus"]
        redis["Upstash Redis<br/>locks · rate limit · cache"]
        worker["/api/worker<br/>event dispatcher"]
        wfapi["/api/workflow<br/>signed execution receiver"]
    end

    subgraph data["state & storage"]
        pg[("PostgreSQL<br/>31 models · 42 migrations")]
        pine[("Pinecone<br/>per-org namespaces · dual-table gen")]
        push["Pusher<br/>authorized private channels"]
    end

    subgraph ai["ai runtime & provider"]
        provider["provider resolver<br/>BYOK AES-256-GCM"]
        tools["agent tools & proposals<br/>proposed → confirmed"]
    end

    canvas -->|save & trigger| actions
    actions --> write
    write --> pg
    write --> voutbox
    voutbox --> qstash
    write -.->|legacy cdc| qstash

    qstash --> worker
    worker -->|embedding| provider
    worker -->|email| pg
    provider --> pine

    actions -->|start run / handoff| wfapi
    wfapi -->|persist step + outbox| pg
    wfapi --> woutbox
    woutbox --> qstash
    qstash --> wfapi
    wfapi -->|evaluate & compensate| pg
    wfapi -->|step & run telemetry| push
    push --> runs

    agentui -->|propose action / workflow| actions
    actions --> tools
    tools --> write
    tools --> aoutbox
    aoutbox --> qstash
    tools --> push

    mw --> actions
    apiroutes --> pg
    redis --- actions
    redis --- wfapi

    classDef trust stroke-width:1px,stroke-dasharray:3 3
    class mw,apiroutes trust
```

The dashed nodes are the ones worth reading twice: **`middleware` is a session
gate, not a tenant gate**, and it excludes `/api` entirely — so every API route
must authenticate itself. That is a deliberate boundary, but it means the
invariant lives in each route, not in one place.

---

## data model

31 models, 21 enums, PostgreSQL. Every tenant-scoped table hangs off
`Organization` directly or reaches it by relation.

| | model | role |
|---|---|---|
| **tenant** | `Organization` | root. unique `slug`, `storageUsed` / `storageLimit` quota, billing fields |
| | `User` | email, name, role relations, created API keys |
| | `Membership` | `@@unique([userId, orgId])`, carries `Role` (`ADMIN`, `MANAGER`, `MEMBER`) |
| | `Invitation` | unique token, role, expiry, status |
| **work** | `Project` | `@@unique([name, orgId])` |
| | `Task` | status, priority, assignee &rarr; project &rarr; org |
| | `Comment`, `Attachment` | discussion and UploadThing `fileKey` |
| **workflow** | `Workflow` | `uiNodes`, `uiEdges`, compiled `definition`, `isActive` |
| | `WorkflowRun` | status, shared `context` + `contextVersion`, `lastAdvancedAt`, immutable `definitionSnapshot`, `definitionHash` |
| | `StepRun` | `@@unique([runId, stepId])`, attempts, compensation attempts, `compensationClaimedBy`, `compensationClaimExpiresAt` |
| | `WorkflowOutbox` | transactional outbox for reliable queue dispatch: dedupe key, status, lease token, lease expiry, retry count |
| | `ExecutionAuditLog` | per-step trace: level, payload, latency, compensation receipts |
| **agent** | `AgentSession` | `currentStep`, `terminalReason`, `promptVersion` |
| | `AgentToolExecution` | proposal + result, confirmation and expiry audit trail |
| | `AgentMessage` | transcript rows keyed by step |
| | `AgentOutboxEvent` | idempotency key, `messageId`, attempts, `availableAt` backoff |
| **vector & storage** | `VectorEntityHead` | dual-table generation head: tracks active generation, source entity type/id, version |
| | `VectorGeneration` | generation record: status, Pinecone chunk count, content hash, physical verification digest |
| | `VectorOutboxEvent` | atomic mutation capture for task & attachment vector embeddings |
| | `DomainOutboxEvent` | transactional cascading domain deletions for tasks and attachments |
| **infra** | `EventLog` | consumer dedup by `messageId`, worker lease token fencing |
| | `AnalyticsEvent`, `RazorpayEvent` | analytics rows; webhook dedup keyed on event id |
| **security** | `OrganizationApiKey` | `@@unique([orgId, provider, purpose])`, AES-256-GCM ciphertext, IV, tag, `keyVersion`, `status` |

The schema's inline comments are load-bearing — `contextVersion`,
`definitionSnapshot`, `WorkflowOutbox`, `VectorEntityHead`, `AgentOutboxEvent`, and
`AgentToolExecutionStatus` each document the specific bug they exist to prevent.

---

## module map

| path | owns |
|---|---|
| `src/lib/workflow/` | engine: `execution/{evaluator,resolver,state,mutex,wrapper,trigger,compensation-claim,outbox}`, `actions/core/{create-task,send-email,generate-report}`, `validation/canonical-hash`, `graph-ui/compiler`, `maintenance` |
| `src/lib/workflow-types/` | contracts: `action-registry`, `snapshot`, `type`, `workflow-proposal` |
| `src/lib/ai/agent/` | agent runtime, tools, registry, policy, outbox, session service |
| `src/lib/ai/` | provider binding, organization-aware resolver (BYOK), `semantic-cache`, prompts |
| `src/lib/vector/` | text extraction, semantic chunking, Pinecone client, generation state, retriever, outbox |
| `src/lib/deletion/` | transactional cascading deletions for tasks, projects, attachments, and domain cleanup outbox |
| `src/lib/events/` | event schemas, queue, router, worker factory, domain cleanup |
| `src/lib/tasks/` | canonical task/project writes (`createTaskInOrg`, `updateTaskInOrg`) — the shared write path |
| `src/lib/locking/` | token-checked Redis lock primitive + heartbeat |
| `src/lib/prisma/` | driver-adapter client (`db.ts`), event-dispatching `extended.ts` |
| `src/lib/security/` | credential vault (AES-256-GCM BYOK), zero-downtime rotation, distributed rate-limiting, upload validation |
| `src/lib/redis/`, `src/lib/pusher/`, `src/lib/emails/` | clients |
| `src/app/actions/` | server actions; the UI's write surface |
| `src/app/api/` | route handlers; each authenticates itself |
| `src/tests/` | 165 suites, 2,318 tests, node environment, in-memory Prisma double, db-guard, real-DB suites |

Tests run against an in-memory Prisma double, and a setup guard makes that
structural rather than conventional: `jest.setup-db-guard.ts` fails any suite that
tries to construct a real `PrismaClient` without explicit authorization. Dedicated
acceptance suites (`*.realdb.test.ts`) exercise Neon PostgreSQL triggers, row locks,
and immutability constraints.

---

## quickstart

Requires Node 20+ (CI verified on Node 22) and a PostgreSQL database.

```bash
git clone https://github.com/Mayur11code/Forge.git
cd Forge/forge

npm install
cp .env.example .env        # then fill it in
npm run dev
```

The app is served from **`Forge/forge`**, not the repository root — the repo
root holds the README, the assets, and the documentation.

### database

```bash
npx prisma migrate deploy   # 42 applied migrations (including outbox, saga, vector, audit & notifications)
npm run build               # runs `prisma generate` and compiles Next.js with Turbopack
```

Seeding creates a complete demonstration organization (`forge-demo`) with realistic projects, tasks, immutable workflows, and run history:

```bash
# Windows PowerShell
$env:SEED_PASSWORD="ForgeDemoSeed123!"
npm run seed:demo

# Linux / macOS
export SEED_PASSWORD="ForgeDemoSeed123!"
npm run seed:demo
```

Seeding requires `DATABASE_URL` and `SEED_PASSWORD` (or `ALLOW_INSECURE_SEED=true`). Seed credentials and demo organization details are printed upon completion.

### environment

`forge/.env.example` is committed and documents every variable with the
`file:line` that reads it, so you can tell what a missing value actually breaks.
Nothing in it is a real secret.

Only two variables are needed to boot:

| variable | read by |
|---|---|
| `DATABASE_URL` | `src/lib/prisma/db.ts:5`, `prisma/seed.ts:6` |
| `AUTH_SECRET` | `src/lib/auth/auth.ts:18`, `auth.config.ts:5` |

Everything else is feature-scoped — the app starts without it and fails when you
use that feature. Three worth knowing about up front:

- **`GEMINI_API_KEY` is the default model credential.** Gemini is the primary provider
  (`src/lib/ai/provider.ts:7`), complemented by organization-level BYOK keys.
- **`QSTASH_URL` and `QSTASH_TOKEN` are required for async dispatch.** `src/lib/events/queue.ts:22`
  and `:26` throw if either is missing, so the event bus and outbox dispatchers require them.
- **`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` power distributed locks and rate limits.**

### tests & CI

```bash
npm test                                  # 165 suites, 2,318 unit/integration tests
npm run test:watch
npm run test:rate-limit:live               # Live Upstash Redis rate-limit verification
npx playwright test src/tests/e2e/product-acceptance.test.ts # E2E Acceptance Matrix (J1-J10A & G0-G7)
```

Continuous integration is enforced via **GitHub Actions** (`.github/workflows/ci.yml`)
on every push and pull request to `main`. The pipeline runs under Node 22:
- `npx prisma generate`
- `npx next typegen`
- `npx tsc --noEmit` (strict compile-time verification)
- `npm test` (all 165 test suites / 2,318 tests)
- `npm run lint` (zero ESLint errors)

---

## production hardening & security milestones

The codebase has undergone systematic production-grade hardening passes:

1. **H1 — Environment Isolation & Airgap:** Strict compile-time and runtime `server-only` airgap. On-demand subsystem validation preventing unrelated build failures while strictly redacting credential values in error diagnostics.
2. **H2 — Zero-Downtime Credential Rotation:** Dynamic primary-to-fallback failover for Gemini, Pinecone, and QStash with non-retryable error classification and secret-redacting audit telemetry.
3. **H3 — Distributed Rate Limiting & AI Admission Control:** Multi-tier sliding-window rate limiting for public/auth API routes and token-bucket admission control for resource-intensive AI operations, backed by distributed Upstash Redis.
4. **BYOK Phase 1 & 1.1 — Secure Credential Vault:** Server-only authenticated encryption (`AES-256-GCM`) with contextual Authenticated Additional Data (AAD) binding tenant identity, provider, and purpose. Strict 32-byte key validation (64-hex / 44-base64), versioned keyrings, `PENDING_VALIDATION` lifecycle invariants, and reviewable offline Prisma migration.
5. **BYOK Phase 2 & 3 — Key Management, Validation & Organization-Aware Provider Resolution:** Admin settings UI (`ApiKeyManagementCard`) and server actions (`apiKeyActions.ts`) for independent `GENERATION` and `EMBEDDING` Gemini slots. Safe staged key replacement lifecycle with CAS concurrency serialization. Dynamic tenant-isolated provider resolver (`resolveOrganizationLanguageModel`, `resolveOrganizationEmbeddingModel`, `resolveOrganizationGenerativeAiClient`) wired across Chat RAG, Triage, Agent Loop, Stream Audit, Embedding Worker, and Vector Retrieval.
6. **Vector Phase B & UPPR 4.1 — Durable Generation State & Transactional Outbox:** Dual-table generation state (`VectorEntityHead`, `VectorGeneration`), transactional outbox (`VectorOutboxEvent`), worker lease fencing (`EventLog`), physical Pinecone readback verification, hierarchical deletion locking, and domain deletion outbox (`DomainOutboxEvent`).
7. **Workflow F-01 & F-05A — Saga Compensation Dispatch & Ownership Foundation:** Worker terminal guard dispatching `COMPENSATE` during `ROLLING_BACK` phase, exclusive compensation claim leases (`compensationClaimedBy`, `compensationClaimExpiresAt`) preventing split-brain rollback execution.
8. **Workflow F-02 — Fail-Safe Compensation Contract & Task Reversal:** Idempotent `createTaskAction.compensate()` with row-level `FOR UPDATE` locking, genuine no-op detection, cascading deletion guards (preventing task deletion when dependent comments/attachments exist), vector head tombstoning, outbox cancellation, and durable `COMPENSATION_TASK_DELETED` audit trail receipts.
9. **Workflow F-03 — Immutable Workflow Definition Contract & Action Version Pinning:** Capture immutable definition snapshots (`definitionSnapshot`, canonical SHA-256 `definitionHash`) under `SELECT ... FOR SHARE` row locks at workflow ignition. Enforce physical immutability via PostgreSQL `BEFORE INSERT` and `BEFORE UPDATE` database triggers. Strict action versioning registry (`formatActionKey(id, version)`) with pinned core actions (`@1.0.0`).
10. **Workflow F-04 — Transactional Workflow Outbox & Reliable Queue Dispatch:** PostgreSQL transactional outbox pattern enclosing `StepRun` state transitions and `WorkflowOutbox` dispatch intents in a single database transaction. Colon-free SHA-256 deduplication identifiers for QStash compliance, atomic CAS batch claiming, lease token fencing, expired lease recovery, bounded exponential backoff with dead-letter parking, tenant-scoped operator re-drive, and maintenance sweeper drainage.
11. **M8 — Audit Log Viewer, Notifications & Attachment UX:** Organization audit log viewer (`/audit`), in-app notification feed drawer with read status tracking, and transactional attachment deletion with instant vector tombstoning.
12. **M9 — Commercial UX Reset, Navigation Normalization & UI Completeness:** Decommissioned broken Razorpay checkout UX (Developer Edition mode), normalized `/tasks` case routing, and built complete loading skeletons, empty states, and 404 boundaries.
13. **M10 — Release 1 Acceptance & Product Verification (ACCEPTED WITH EXPLICIT DEFERRALS):** Deterministic `forge-demo` seed environment, full 10-journey automated Playwright acceptance suite (`product-acceptance.test.ts`), and operator user guide. Formally accepted by repository owner; Milestone M11 unblocked.

---

## status & known limitations

This is an authentic systems engineering piece. The following statuses reflect the exact state of Release 1:

**Security, Tenancy & Execution Integrity**

| issue | detail | status |
|---|---|:---:|
| **`I6` — cross-tenant workflow execution** | `startWorkflow` requires verified `orgId` in predicate; `triggerWorkflowRun` enforces `getOrgAccess` session RBAC. | **Resolved** |
| **Unauthenticated billing order creation** | Decommissioned in M9 (`FC-033`). Returns `410 Gone` and operates in Developer Preview. | **Resolved** |
| **Unauthenticated workflow test route** | `test-run` route enforces session `auth()`, derives `orgId` from membership, and applies `REQUEST_WORKFLOW_TEST_RUN` rate limit. | **Resolved** |
| **Attachment deletion scope & cascade** | `deleteAttachmentTransactionally` verifies caller membership in the task's project organization and transactionally enqueues domain cleanup. | **Resolved** |
| **RAG index staleness on task mutation/deletion** | Dual-table generation state (`VectorEntityHead`, `VectorGeneration`), `VectorOutboxEvent` for task mutations, and `DomainOutboxEvent` for cascading task deletions. | **Resolved** |
| **Attachment vector ingestion** | Transactional `createAttachment` writes attachment records and captures `VectorOutboxEvent` intents atomically in the same database transaction. | **Resolved** |
| **Live run streaming channel authorization** | `api/pusher/auth/route.ts` authorizes `private-workflow-${runId}` after verifying caller membership in the workflow's organization. | **Resolved** |
| **Step transition and queue divergence** | F-04 transactional workflow outbox (`WorkflowOutbox`) commits step updates and dispatch intents atomically, eliminating crash-after-commit delivery loss. | **Resolved** |
| **Workflow definition mutation mid-execution** | F-03 captures immutable definition snapshots under `FOR SHARE` locks; PostgreSQL triggers reject definition changes during active runs. | **Resolved** |
| **`/members` RBAC & invitations** | Real PostgreSQL membership management, role enforcement (`ADMIN`, `MANAGER`, `MEMBER`), and token-based invitation links (`FC-022`). | **Resolved** |
| **Route normalization (`/Tasks` vs `/tasks`)** | Edge Middleware permanent 308 redirect normalizes all paths to lowercase while preserving query parameters (`FC-034`). | **Resolved** |
| **Onboarding & Organization Switcher** | Self-service registration (`/signup`), organization onboarding (`/onboarding`), and workspace switcher (`/select-org`) fully implemented (`FC-034`). | **Resolved** |
| **Google sign-in persistence** | `PrismaAdapter` is mounted, but the schema has no `Account` / `VerificationToken` model. Credentials sign-in is active; OAuth is deferred. | Deferred |
| **Outbound SMTP Email Delivery** | Resend email delivery is deferred pending custom domain DNS records (`FC-006`). Internal notification feed handles alerts. | Deferred |

**Correctness and Wiring**

| issue | detail |
|---|---|
| **Workflow triggers from events** | Core domain events (`task.created`, `task.updated`, `task.completed`, `project.created`) dispatch through the event router. Manual and simulated execution fully supported. |
| **Pinecone vector cleanup** | Vector deletion immediately tombstones PostgreSQL records (`deletedAt != null`), instantly revoking search visibility. Remote Pinecone index pruning is batched via outbox worker. |
| **Commercial Billing** | Decommissioned for Release 1 to eliminate commercial deception. Forge operates in unrestricted Developer Edition / Team Preview mode. |

**Verification & Codebase Health**

- **Automated Test Matrix:** 165 test suites, 2,318 tests passing (100% pass rate) with in-memory Prisma double (`jest.setup-db-guard.ts`).
- **Product Acceptance Matrix:** 11 Playwright E2E browser tests passing against live Next.js + Neon PostgreSQL, covering Journeys J1–J8, J9A, J10A and Gates G0–G7 (`src/tests/e2e/product-acceptance.test.ts`).
- **Real-Database Acceptance:** Dedicated Neon PostgreSQL test suites (`*.realdb.test.ts`) verify physical trigger immutability, outbox concurrency, lease token stealing, and saga compensation rollbacks.
- **Static Analysis & Types:** Strict TypeScript compilation (`npx tsc --noEmit`) passes cleanly; 0 ESLint errors across the entire codebase.
- **Production Build:** Next.js Turbopack build generates 21 static/dynamic routes with zero errors (`npm run build`).

---

## devstats

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-134%2C085%20lines-000?logo=typescript&style=for-the-badge" alt="134,085 lines of TypeScript" />
  <img src="https://img.shields.io/badge/Source-568%20TS%2FTSX%20files-000?style=for-the-badge" alt="568 TS/TSX files" />
  <img src="https://img.shields.io/badge/Tests-207%20files%20%7C%202%2C318%20cases-000?logo=jest&style=for-the-badge" alt="207 test files, 2,318 cases" />
  <img src="https://img.shields.io/badge/Commits-401-000?logo=git&style=for-the-badge" alt="401 commits" />
  <img src="https://img.shields.io/badge/Docs-101%20markdown%20files-000?logo=markdown&style=for-the-badge" alt="101 markdown files" />
</p>

| Metric | Value | Notes |
| --- | --- | --- |
| **TypeScript / TSX** | `134,085` lines | Across `568` tracked `.ts` / `.tsx` files |
| **Test Coverage** | `207` test files | `2,318` Jest tests across `165` suites |
| **Repository Footprint** | `738` tracked files | Includes `101` Markdown architecture & dev-log docs |
| **Commit History** | `401` commits | Active development since `2026-01-18` |

---

## documentation

The architecture is documented separately from the code, and the docs are the
source of truth for intent.

**product completion** — [Release 1 Product Completion Tracker](forge/docs/product/PRODUCT_COMPLETION_TRACKER.md) ·
[Release 1 Verification Record](forge/docs/product/verification-record.md) ·
[Demonstrator Walkthrough Script](forge/docs/demo-script.md) ·
[Operator User Guide](forge/docs/user-guide.md)

**workflows** — [architecture](forge/docs/architecture/workflows/README.md) ·
[historical assignment 37 archive](forge/docs/archive/workflows/assignment-37/)

**agent** — [entry point](forge/docs/architecture/agent/README.md) ·
[security boundaries](forge/docs/architecture/agent/security.md) ·
[runtime](forge/docs/architecture/agent/runtime.md) ·
[tools](forge/docs/architecture/agent/tools.md) ·
[task tools](forge/docs/architecture/agent/task-tools.md) ·
[decisions](forge/docs/architecture/agent/decisions.md) ·
[historical roadmap archive](forge/docs/archive/agent/roadmap.md)

**dev log** — [M2 owner manual acceptance](forge/docs/dev-log/2026-11-27-m2-owner-manual-acceptance.md) ·
[M1 owner manual acceptance](forge/docs/dev-log/2026-11-26-m1-owner-manual-acceptance.md) ·
[F-04 transactional workflow outbox](forge/docs/dev-log/2026-11-10-f04-transactional-workflow-outbox.md) ·
[F-03 immutable workflow definition contract](forge/docs/dev-log/2026-11-10-f03-immutable-workflow-definition-contract.md) ·
[F-02 compensation contract & task rollback](forge/docs/dev-log/2026-11-10-f02-compensation-contract-and-task-rollback.md) ·
[F-01 compensation dispatch & ownership](forge/docs/dev-log/2026-11-09-f01-compensation-dispatch-and-ownership.md) ·
[I6 real-db acceptance](forge/docs/dev-log/2026-10-20-i6-real-db-acceptance.md) ·
[execution handoff](forge/docs/dev-log/2026-10-21-phase-37.12-execution-handoff.md) ·
[full test matrix](forge/docs/dev-log/2026-10-21-phase-37.15-full-test-matrix.md) ·
[CI & lint](forge/docs/dev-log/2026-10-01-lint-and-ci.md)

**security & hardening** — [security audit](forge/docs/architecture/security/2026-10-20-security-audit.md) ·
[credential vault & BYOK](forge/docs/security/credential-vault.md) ·
[distributed rate limiting & AI admission control](forge/docs/security/rate-limiting.md) ·
[zero-downtime credential rotation](forge/docs/security/key-rotation.md)

**archive** — [documentation archive](forge/docs/archive/README.md)

**methodology** — [Universal Prompt Patterns Registry (UPPR) Rev 4.1](docs/pp.md)

---

<p align="center">
  <sub>
    Built with Next.js, Prisma, QStash, Upstash, Pinecone and Gemini ·
    <a href="./forge/prisma/schema.prisma">schema</a> ·
    <a href="./forge/src/lib/workflow">engine</a> ·
    <a href="./forge/src/lib/ai/agent">agent</a>
  </sub>
</p>
