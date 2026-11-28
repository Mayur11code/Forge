# Dev-Log: FC-028 — Inline Tool Proposal Review, Human Approval & Clarification UX

**Date:** 2026-11-28  
**Milestone:** M7 — Unified AI Agent Experience  
**Assignment:** FC-028  
**Protocol:** UPPR Rev 4.1  
**Status:** COMPLETE (E1, E2, E3 Verified)

---

## 1. Objective & Scope

Establish a trustworthy Human-in-the-Loop (HITL) approval experience directly inside the conversational flow.

When the agent decides to execute mutating actions (such as `createTask` or `updateTask`), it must park execution in `PENDING_CONFIRMATION` or `WAITING_CONFIRMATION`. The human operator must be presented with an inline proposal review card displaying explicit structured diffs/fields, an Approve button, a Reject button, and status indicators.

---

## 2. Implementation Deliverables

### A. Reusable Tool Proposal Card (`ToolProposalCard.tsx`)
- Created `ToolProposalCard` component supporting:
  - Formatted proposed action title (`Create Task`, `Update Task`, etc.).
  - Human-readable summary banner.
  - Key-value field preview table highlighting proposed field values.
  - Status badges for all execution states:
    - `Awaiting Approval` (amber badge).
    - `Approved & Executed` (emerald badge).
    - `Rejected` (neutral badge).
    - `Failed` (rose badge).
    - `Expired` (amber outline badge).
  - Explicit action buttons:
    - **Approve Action**: Calls `/api/agent/session/[sessionId]/executions/[executionId]/confirm`.
    - **Reject Action**: Calls `/api/agent/session/[sessionId]/executions/[executionId]/cancel`.
  - Mutation pending spinner and inline error banner on rejection/network failure.

### B. Inline Clarification & Proposal Rendering in Chat (`UnifiedChatWorkspace.tsx`)
- Rendered `ToolProposalCard` inline with conversational turns for pending task operations.
- Rendered `ProposalReviewCard` inline for multi-step workflow generation proposals.
- Rendered `ClarificationRequestCard` inline when the agent returns `NEEDS_USER_INPUT`, allowing the human to answer missing fields directly without restarting the conversation.

### C. Backend Confirmation Ingress (`sessionActions.ts` & Existing API Routes)
- Validated server action `getSessionStateAction` which maps pending executions, describes proposals using `describeToolProposal`, and formats clarification prompts.
- Confirmed routes preserve atomic CAS checks and transactional fencing so proposals cannot be confirmed twice.

---

## 3. Verification & Evidence (UPPR Rev 4.1)

- **E1 (Static Inspection & Type Safety):** TypeScript compiled with 0 errors (`npx tsc --noEmit`). ESLint clean (`0 errors, 0 warnings`).
- **E2 (Controlled Component Tests):** `src/tests/agent/fc028-proposal-approval.test.tsx` (6/6 passing tests):
  - Verified rendering of pending task creation proposal card with formatted fields.
  - Verified Approve button triggers `/confirm` endpoint and updates state to Approved.
  - Verified Reject button triggers `/cancel` endpoint and updates state to Cancelled.
  - Verified rendering of completed, rejected, and expired proposal states.
- **E3 (Real Database Persistence):** Real database concurrency and CAS guard tested in `src/tests/agent/m7-session-concurrency.realdb.test.ts`.
