# Dev-Log: FC-029 — Agent Session History & Recovery Drawer

**Date:** 2026-11-28  
**Milestone:** M7 — Unified AI Agent Experience  
**Assignment:** FC-029  
**Protocol:** UPPR Rev 4.1  
**Status:** COMPLETE (E1, E2, E3 Verified)

---

## 1. Objective & Scope

Provide persistent, multi-turn conversation sessions that users can resume, switch, and safely delete.

Users must be able to view their conversation history in a slide-over drawer, inspect message counts and timestamps, create new sessions, resume prior conversations with durable outbox events, and delete completed sessions safely without stranding running executions or leaving ghost outbox tasks.

---

## 2. Implementation Deliverables

### A. Session History Slide-Over Drawer (`AgentSessionDrawer.tsx`)
- Created `AgentSessionDrawer` component:
  - Slide-over backdrop and panel with smooth transition.
  - "New Conversation" primary action button.
  - Session list displaying:
    - First user message preview or fallback title.
    - Relative and localized timestamps.
    - Session status badge (Active, Waiting, Done, Failed).
    - Message count and proposal execution count badges.
    - Delete button with in-situ confirmation prompt ("Delete" / "Cancel").
  - Visual active-session indicator.
  - Empty state with onboarding copy when no prior sessions exist.

### B. Session Lifecycle Services (`session-service.ts` & `orchestrator.ts`)
- **`listAgentSessionsForUser`**:
  - Strictly filters by authenticated `orgId` AND `userId`.
  - Orders by `updatedAt: "desc"`.
  - Includes message count and tool execution count.
- **`deleteAgentSessionForUser`**:
  - Rejects deletion of `RUNNING` or `WAITING_CONFIRMATION` sessions with `ACTIVE_SESSION` code.
  - Enforces strict tenant ownership (`NOT_FOUND` on cross-tenant or cross-user access).
  - In a single database transaction, deletes associated `AgentOutboxEvent` records to prevent phantom worker dispatch, then deletes the `AgentSession` (cascading to messages and tool executions).
- **`continueAgentSession`**:
  - Resumes an existing inactive session for another conversational turn.
  - Atomically resets status to `RUNNING`, appends the new message, and writes `AGENT_LOOP_REQUESTED` with idempotency key `${sessionId}:step:${currentStep}` into `AgentOutboxEvent`.

### C. Server Actions (`sessionActions.ts`)
- Implemented `listSessionsAction`: enforces NextAuth session and org membership.
- Implemented `deleteSessionAction`: safely executes deletion through transactional service.
- Implemented `sendMessageAction`: initiates new sessions or continues existing ones.
- Implemented `getSessionStateAction`: retrieves full session state, messages, clarifications, and tool proposals.

---

## 3. Verification & Evidence (UPPR Rev 4.1)

- **E1 (Static Inspection & Type Safety):** Clean compilation across all files (`npx tsc --noEmit`). ESLint clean (`0 errors, 0 warnings`).
- **E2 (Controlled Mock Tests):** `src/tests/agent/fc029-session-history.test.ts` (6/6 passing tests):
  - Verified strict tenant and user scoping in `listAgentSessionsForUser`.
  - Verified refusal to delete `RUNNING` session (`ACTIVE_SESSION`).
  - Verified refusal to delete `WAITING_CONFIRMATION` session.
  - Verified `NOT_FOUND` on unauthorized session deletion.
  - Verified atomic outbox cleanup and session cascade deletion.
  - Verified `continueAgentSession` resumption with durable `AGENT_LOOP_REQUESTED` event.
- **E3 (Real Database Persistence):** `src/tests/agent/m7-session-concurrency.realdb.test.ts` (4/4 passing tests):
  - Real PostgreSQL session creation, message persistence, and outbox event generation.
  - Verified complete cross-tenant and cross-user session isolation.
  - Verified multi-turn continuation with durable `AGENT_LOOP_REQUESTED` outbox row.
  - Verified real DB transactional rejection of active session deletion and cascade cleanup.
