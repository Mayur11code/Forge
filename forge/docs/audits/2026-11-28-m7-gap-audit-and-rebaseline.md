# FORGE M7 — PHASE 0 GAP AUDIT & ARCHITECTURE REBASELINE

**Milestone:** M7 — Unified AI Agent Experience  
**Protocol:** UPPR Rev 4.1  
**Audit Date:** 2026-11-28  
**Baseline SHA:** `40a23ee89b4aae8a8a50abb714b5c0fd7b4a4f6b`  
**Git Branch:** `feat/m1-identity-and-latenight-landing`  
**Authoritative Baseline:** M6 owner acceptance PASS (2026-11-28); 150/150 test suites passed, 2,223/2,223 tests green.  
**Target Assignments:**
- `FC-027`: Unified Conversational AI Assistant Workspace (`/org/[orgId]/ai`)
- `FC-028`: Inline Tool Proposal Review, Human Approval & Clarification UX
- `FC-029`: Agent Session History & Recovery Drawer

---

## 1. Executive Summary & Audit Authority

This document establishes the verified baseline of Forge's AI agent and vector subsystems prior to implementing Milestone M7.

The local repository is authoritative. All claims in historical documentation (`docs/architecture/agent/*`) were cross-referenced against actual source files in `forge/src/lib/ai/`, `forge/src/lib/vector/`, `forge/src/app/api/agent/`, and `forge/src/features/organizations/components/ai/`.

### Reconciled Baseline State
1. **Milestones M0 through M6 are ACCEPTED and CLOSED.**
2. **Current Tracker Status:** All 26 assignments from `FC-001` through `FC-026` are `DONE (Complete, Remediated & Verified)`.
3. **M7 Status:** Currently `NOT_STARTED` across `FC-027`, `FC-028`, and `FC-029`.
4. **Working Tree Safety:** Working tree modifications from M6 are strictly preserved without commits, pushes, merges, resets, or discards.

---

## 2. Current Agent Architecture & Implementation Inventory

Forge possesses a sophisticated, durable, event-driven agent infrastructure built to withstand worker crashes, restarts, and network disconnects. It explicitly separates untrusted LLM reasoning from backend authorization, validation, and mutation execution.

```mermaid
flowchart TD
    subgraph INGRESS["1. User & Client Ingress"]
        UI["Conversational Workspace (/org/[orgId]/ai)"]
        INIT["POST /api/agent/init"]
        REC["GET /api/agent/session/[sessionId]"]
        CONF["POST /api/agent/.../confirm"]
        CANC["POST /api/agent/.../cancel"]
        CLAR["POST /api/agent/.../clarification"]
    end

    subgraph DURABLE_STATE["2. PostgreSQL & Outbox (Source of Truth)"]
        SESS[("AgentSession\n(RUNNING / WAITING_CONFIRMATION / COMPLETED / FAILED / CANCELLED)")]
        MSG[("AgentMessage\n(Transcript: user, assistant, tool)")]
        EXEC[("AgentToolExecution\n(PENDING / RUNNING / PENDING_CONFIRMATION / COMPLETED / CANCELLED / EXPIRED)")]
        OUTBOX[("AgentOutboxEvent\n(Transactional Event Intent)")]
    end

    subgraph ASYNC_WORKERS["3. Queue & Background Execution"]
        DISPATCH["Outbox Dispatcher (QStash)"]
        LOOP_W["Agent Loop Worker\n(/api/worker/agent-loop)"]
        TOOL_W["Tool Execution Worker\n(/api/worker/agent-tool)"]
    end

    subgraph DOMAIN_CORE["4. Domain Authority & Services"]
        LLM["Gemini Model (generateText)"]
        RAG["Vector Store (Pinecone Namespace: orgId)"]
        PG_DATA["PostgreSQL (Tasks, Projects, Workflows)"]
        REGISTRY["Tool Registry & Policy\n(READ_ONLY vs WRITE)"]
        CANONICAL["Canonical Operations\n(createTaskInOrg, updateTaskInOrg, listTasksInOrg)"]
    end

    UI --> INIT
    UI --> REC
    UI --> CONF
    UI --> CANC
    UI --> CLAR
    INIT --> SESS
    INIT --> MSG
    INIT --> OUTBOX
    OUTBOX --> DISPATCH
    DISPATCH --> LOOP_W
    LOOP_W --> SESS
    LOOP_W --> LLM
    LLM --> REGISTRY
    REGISTRY -->|WRITE| EXEC
    REGISTRY -->|READ| TOOL_W
    CONF --> EXEC
    CANC --> EXEC
    CLAR --> MSG
    EXEC --> DISPATCH
    DISPATCH --> TOOL_W
    TOOL_W --> CANONICAL
    CANONICAL --> PG_DATA
```

### Exact Inventory of Existing Components

| Path | Purpose & Current State |
| :--- | :--- |
| `src/app/api/agent/init/route.ts` | Validates session, admission rate limit, creates `AgentSession` + initial `AgentMessage` + `AGENT_LOOP_REQUESTED` outbox event in one transaction. Returns 202. |
| `src/app/api/agent/session/[sessionId]/route.ts` | Complete session recovery endpoint. Returns session metadata, messages, pending clarification, pending proposal, settled proposal outcome, and tool executions with public error redaction. |
| `src/app/api/agent/session/[sessionId]/executions/[executionId]/confirm/route.ts` | Body-less idempotent tool confirmation endpoint. CAS `PENDING_CONFIRMATION` &rarr; `PENDING`, records outbox dispatch. |
| `src/app/api/agent/session/[sessionId]/executions/[executionId]/cancel/route.ts` | Body-less cancellation endpoint. CAS `PENDING_CONFIRMATION` &rarr; `CANCELLED`, writes decline message, re-drives loop. |
| `src/app/api/agent/session/[sessionId]/clarification/route.ts` | Ingests human answers to `MissingUserInputField[]` requirements, clears human-wait, records loop re-drive. |
| `src/app/api/agent/session/[sessionId]/criticality/route.ts` | Persists operator criticality decisions for workflow proposals. |
| `src/app/api/agent/session/[sessionId]/proposal-approval/route.ts` | Authorizes and approves workflow proposals. |
| `src/app/api/agent/session/[sessionId]/proposal-decline/route.ts` | Declines workflow proposals. |
| `src/app/api/agent/session/[sessionId]/proposal-materialize/route.ts` | Materializes approved workflow proposals into immutable `Workflow` models. |
| `src/lib/ai/agent/orchestrator.ts` | Transactional session starter `startAgentSession`. |
| `src/lib/ai/agent/loop-runner.ts` | Runs single model turn with max-step gating (`MAX_AGENT_STEPS = 5`), message mapping, Gemini invocation, and tool call classification. |
| `src/lib/ai/agent/tool-worker.ts` | Executes tool calls using trusted `ToolExecutionContext` (`orgId`, `userId`, `executionId`). |
| `src/lib/ai/agent/session-service.ts` | Durable session queries, CAS step increments, status updates (`completeAgentSession`, `failAgentSession`, `cancelAgentSession`, `markAgentSessionWaiting`). |
| `src/lib/ai/agent/tools/registry.ts` | Single source of truth for tools: `createTask` (WRITE), `updateTask` (WRITE), `listTasks` (READ_ONLY), `generateWorkflow` (READ_ONLY). |
| `src/lib/ai/agent/tools/policy.ts` | Policy definitions: `READ_ONLY_POLICY` vs `WRITE_POLICY` (requires confirmation). |
| `src/features/organizations/components/ai/ChatWorkspace.tsx` | Legacy stateless chat component wired to `/api/chat` (unrelated to `AgentSession`). |
| `src/features/organizations/components/ai/WorkflowProposalPanel.tsx` | Client polling panel for workflow proposals; mounts `ProposalReviewCard`, `ClarificationRequestCard`, and `ProposalGraphPreview`. |
| `src/features/organizations/components/ai/ProposalReviewCard.tsx` | Specialized review card for workflow generation proposals. |
| `src/features/organizations/components/ai/ClarificationRequestCard.tsx` | Interactive form answering `MissingUserInputField[]`. |
| `src/lib/vector/retreiver.ts` | Pinecone vector search with active-generation filtering, V2 schema enforcement, and provenance tracking. |
| `src/lib/vector/client.ts` | Isolated tenant Pinecone store instantiator: `getTenantVectorStore(orgId)`. |

---

## 3. Database Models & State Machine Verification

Inspection of `prisma/schema.prisma` confirms:

### A. `AgentSession`
- `status`: `AgentSessionStatus` (`RUNNING`, `WAITING_CONFIRMATION`, `COMPLETED`, `FAILED`, `CANCELLED`).
- `currentStep`: Integer incremented via atomic CAS.
- Relations: Cascades on delete to `AgentMessage` and `AgentToolExecution`.
- Indexes: `@@index([orgId, userId, createdAt])`, `@@index([userId, updatedAt])`, `@@index([status, updatedAt])`.

### B. `AgentToolExecution`
- `status`: `AgentToolExecutionStatus` (`PENDING`, `RUNNING`, `COMPLETED`, `FAILED`, `CANCELLED`, `EXPIRED`, `PENDING_CONFIRMATION`).
- `input`: Immutable JSON payload persisted before human review; confirmation never mutates or regenerates arguments.
- `proposalState`: `AgentProposalState` (`AWAITING_CRITICALITY`, `AWAITING_APPROVAL`, `APPROVED`, `MATERIALIZED`, `DECLINED`, `EXPIRED`).

### C. `AgentOutboxEvent`
- Outbox pattern ensuring atomic transaction between database state changes and QStash worker delivery.

### D. Session Deletion Feasibility (No Schema Migration Needed)
Because `AgentSession` has `onDelete: Cascade` to both `AgentMessage` and `AgentToolExecution`, safe deletion of inactive sessions (`COMPLETED`, `FAILED`, `CANCELLED`) can be executed via Prisma without requiring a schema migration or DDL alteration. Active sessions (`RUNNING`, `WAITING_CONFIRMATION`) are protected from premature deletion by application CAS gating.

---

## 4. RAG & Vector Retrieval Infrastructure Audit

Inspection of `src/lib/vector/`:
1. **Tenant Isolation:** Enforced at client initialization in `getTenantVectorStore(orgId)` via Pinecone namespaces (`index.namespace(orgId)`). Cross-tenant queries are physically segregated at the vector index level.
2. **Authoritative Grounding:** `filterActiveRagCandidates` checks returned matches against PostgreSQL `VectorEntityHead`. Deleted or tombstoned records (`isTombstone: true`), obsolete generations, and mismatched revisions are filtered out before reaching context assembly.
3. **Indexed Entities:** Currently indexes `TASK` and `ATTACHMENT` (files). Workflows and historical executions are not in Pinecone; they are queried directly from PostgreSQL.
4. **Current Retrieval Gap in `AgentLoop`:** While `/api/chat` uses vector retrieval, `src/lib/ai/agent/loop-runner.ts` currently does **not** inject retrieved context into the agent model turn! The agent loop relies purely on static system prompt instructions and explicit tool calls.
5. **Required M7 Capability:**
   - Grounded context synthesis: Ingest relevant organization tasks, workflows, and documents into a bounded, untrusted reference context section.
   - Separation of authority: Retrieved text must be labelled as untrusted reference data, explicitly disallowing prompt injection from altering tool policies or tenant boundaries.

---

## 5. Existing Implementation vs. Tracker Gaps Matrix

| Capability | Existing Implementation | Missing Behavior | Proposed Change (M7) |
| :--- | :--- | :--- | :--- |
| **Conversational UI** | `ChatWorkspace.tsx` mounted at `/ai`, but calls legacy `/api/chat`. | Lacks connection to durable `AgentSession`, Pusher agent channel, inline proposal cards, and session recovery. | Refactor `/org/[orgId]/ai/page.tsx` and create unified conversational workspace wired to `AgentSession` lifecycle. |
| **Agent Session Creation** | `POST /api/agent/init` functional. | Client does not automatically initialize or resume sessions cleanly from URL. | Wire unified workspace to `/api/agent/init` and restore state via session query params. |
| **Model Loop** | `loop-runner.ts` executes 1 tool call per turn with max 5 steps. | No project context or document RAG injected into model context. | Provide organization-scoped context assembly (tasks, workflows, docs) in system prompt. |
| **Project Context Retrieval** | `retreiver.ts` exists for `/api/chat`. | Agent loop cannot answer general queries about workflows, stuck tasks, or project health without multi-step manual tool calling. | Implement grounded context retrieval helper in `src/lib/ai/agent/` scoped to `session.orgId`. |
| **Pinecone Integration** | `getTenantVectorStore(orgId)` namespaces Pinecone. | Not integrated into agent loop prompt assembly. | Bind tenant-isolated vector search into agent context builder. |
| **Task Retrieval** | `listTasks` tool exists. | Read-only questions require a full tool turn instead of immediate conversational answers. | Augment prompt with organization summary and keep `listTasks` for deep targeted queries. |
| **Workflow Retrieval** | None in agent tools. | Assistant cannot answer questions about published workflows or execution errors. | Add workflow inspection queries grounded in PostgreSQL `Workflow` and `WorkflowRun`. |
| **Tool Registry & Policy** | `registry.ts` and `policy.ts` complete. | Works as designed. | Maintain existing four tools (`createTask`, `updateTask`, `listTasks`, `generateWorkflow`). |
| **Persisted Proposals** | `AgentToolExecution.input` persisted. | Works as designed. | Preserve verbatim input persistence. |
| **Approval / Rejection** | `/confirm` and `/cancel` endpoints exist. | No inline UI card for task mutations (only workflow panel exists). | Implement `ToolProposalCard.tsx` rendering task creation/update proposals with Approve/Reject buttons. |
| **Clarification** | `/clarification` endpoint and `ClarificationRequestCard.tsx` exist. | Only mounted in `WorkflowProposalPanel`. | Mount clarification prompts inline in conversational transcript. |
| **Proposal Cards** | `ProposalReviewCard.tsx` handles workflows. | No card handles `createTask` or `updateTask` proposals. | Create `ToolProposalCard.tsx` for task mutations and embed in transcript. |
| **Session History** | None. `AgentSession` rows exist in DB but no API lists them for user. | Users cannot see previous conversations, switch sessions, or resume past threads. | Implement `sessionActions.ts` (`listAgentSessions`, `deleteAgentSession`) and `AgentSessionDrawer.tsx`. |
| **Session Switching** | None. | URL does not preserve `sessionId`. | Synchronize active session in URL query parameter (`?sessionId=...`). |
| **Session Deletion** | None. | Users cannot delete sessions. | Implement safe deletion in `sessionActions.ts` with ownership checks and active-session protection. |
| **Session Recovery** | `GET /api/agent/session/[sessionId]` exists. | Workspace UI does not call it on refresh. | Wire unified workspace to re-read session state on mount/refresh. |

---

## 6. Implementation Plan & Sequencing

### Phase 1: FC-027 — Unified Conversational Workspace & Grounded Context
1. Create context retrieval helper `src/lib/ai/agent/services/context-retrieval.ts`:
   - Scoped strictly to `session.orgId`.
   - Aggregates recent tasks, active projects, and published workflows from PostgreSQL.
   - Queries Pinecone namespace for relevant documents with prompt-injection airgapping.
2. Update `loop-runner.ts` and `system-prompt.ts`:
   - Inject `<RETRIEVED_CONTEXT>` section marked as untrusted reference data.
   - Instruct model to provide grounded citations and distinguish facts from inferences.
3. Build `src/features/organizations/components/ai/UnifiedChatWorkspace.tsx`:
   - Replaces disconnected `ChatWorkspace.tsx`.
   - Integrates with `AgentSession` state, Pusher channel for live tokens/status, and recovery API.

### Phase 2: FC-028 — Inline Tool Proposal Review & Clarification UX
1. Create `src/features/organizations/components/ai/ToolProposalCard.tsx`:
   - Displays proposed action name (`createTask`, `updateTask`).
   - Shows human-readable target, fields, and values derived from server `describeToolProposal`.
   - Action buttons: "Approve" (calls `/confirm`) and "Reject" (calls `/cancel`).
   - Renders settled states: `CONFIRMED`, `CANCELLED`, `EXPIRED`.
2. Integrate inline review into `UnifiedChatWorkspace.tsx`:
   - Render `ToolProposalCard` for task mutations.
   - Render `ProposalReviewCard` for workflow proposals.
   - Render `ClarificationRequestCard` when user input is required.

### Phase 3: FC-029 — Session History, Switching & Safe Deletion
1. Create server actions in `src/app/actions/ai/sessionActions.ts`:
   - `listAgentSessions(orgId)`: Enforces `getOrgAccess` and `userId` ownership.
   - `deleteAgentSession(sessionId, orgId)`: Verifies user ownership, rejects active sessions (`RUNNING`, `WAITING_CONFIRMATION`), and cascades deletion.
   - `continueAgentSession(sessionId, orgId, message)`: Appends follow-up user message and queues next agent turn.
2. Create `src/features/organizations/components/ai/AgentSessionDrawer.tsx`:
   - Slide-over drawer listing recent sessions with status badges and relative timestamps.
   - "New Chat" button to start a fresh thread.
   - Delete button with confirmation modal.
3. Wire `/org/[orgId]/ai/page.tsx` with session history drawer and deep linking.

### Phase 4: Verification, Regression & E3 Testing
1. Dedicated unit & component suites:
   - `src/tests/agent/fc027-conversational-rag.test.ts`
   - `src/tests/agent/fc028-proposal-approval.test.ts`
   - `src/tests/agent/fc029-session-history.test.ts`
2. Real PostgreSQL E3 concurrency tests:
   - `src/tests/agent/m7-session-concurrency.realdb.test.ts`
3. Full repository test pass (asserting 150+ suites, 2,223+ tests, 0 regressions).
4. TypeScript, ESLint, and Next.js build verification.
