# Dev-Log: FC-032 — In-App Notification Feed & Delivery Preferences

**Date:** 2026-11-28  
**Milestone:** M8 — Files, Search, Notifications & Audit Experience  
**Assignment:** FC-032  
**Protocol:** UPPR Rev 4.1  
**Status:** COMPLETE (E1, E2, E3, Browser E2E Verified)

---

## 1. Objective & Scope

Establish a durable, real-time-capable in-app notification pipeline for task assignment and workflow terminal-state outcomes.

The system ensures notifications are persisted to PostgreSQL with tenant scoping, user delivery preference gating, self-assignment suppression, idempotent creation, and interactive mark-read capabilities from the application header popover.

---

## 2. Implementation Deliverables

### A. Additive Schema Migration (`forge/prisma/schema.prisma` & `20261128145450_m8_audit_notifications`)
- Created additive models:
  - `Notification`: `id`, `orgId`, `recipientUserId`, `type` (`TASK_ASSIGNED`, `TASK_REASSIGNED`, `WORKFLOW_SUCCESS`, `WORKFLOW_FAILED`, `WORKFLOW_INTERVENTION`), `title`, `body`, `actionUrl`, `isRead`, `idempotencyKey` (unique), `createdAt`.
  - `NotificationPreference`: `id`, `userId`, `orgId`, `taskAssigned` (boolean, default true), `workflowSuccess` (boolean, default true), `workflowFailed` (boolean, default true), `emailDelivery` (boolean, default false), `updatedAt`.
  - Indexes: `[recipientUserId, orgId, isRead]`, `[orgId, createdAt]`, unique `[userId, orgId]`.

### B. Durable Notification Service (`forge/src/lib/notifications/service.ts`)
- `dispatchNotification({ orgId, recipientUserId, actorUserId, type, title, body, actionUrl, idempotencyKey })`:
  - Self-assignment suppression: Drops notification if `actorUserId === recipientUserId`.
  - Preference enforcement: Checks `NotificationPreference` for recipient; skips creation if user disabled notifications for the event type.
  - Idempotency: Protects against duplicate deliveries via database unique constraint on `idempotencyKey`.
- `getUnreadNotificationCount(userId, orgId)`: Returns current unread count scoped strictly to user and tenant.
- `getUserNotifications(userId, orgId)`: Fetches recent notifications (limit 30) ordered by `createdAt DESC`.
- `markNotificationRead(notificationId, userId, orgId)`: Scoped update marking single notification read.
- `markAllNotificationsRead(userId, orgId)`: Scoped batch update marking all unread notifications read.
- `getNotificationPreferences(userId, orgId)` & `updateNotificationPreferences(...)`: Manages user delivery configurations.

### C. Workflow Terminal Notification Dispatcher (`forge/src/lib/notifications/workflow-notifications.ts`)
- Integrated into terminal-state transitions in `forge/src/lib/workflow/execution/evaluator.ts`.
- Authoritatively notifies the workflow creator/initiator upon terminal transitions:
  - `COMPLETED` -> `WORKFLOW_SUCCESS`
  - `FAILED` -> `WORKFLOW_FAILED`
  - `REQUIRES_INTERVENTION` -> `WORKFLOW_INTERVENTION`
- Prevents duplicate notifications using deterministic idempotency keys (`notif_wf_{runId}_{terminalStatus}`).

### D. Task Assignment & Reassignment Notification Wiring
- Wired into `createTaskInOrg` (`forge/src/lib/tasks/create-task.ts`) upon task creation with an assignee.
- Wired into `updateTaskInOrg` (`forge/src/lib/tasks/update-task.ts`) upon task reassignment, detecting assignee changes and notifying the new assignee. Suppresses notification if assignee did not change or if creator self-assigned.

### E. User Interface & Preferences Modal (`forge/src/features/notifications/components/`)
- `NotificationPopover.tsx`:
  - Positioned in the application header (`WorkspaceContentShell.tsx`).
  - Bell trigger displays dynamic numeric unread badge with polling and real-time updates.
  - Displays empty state when feed is clear.
  - Interactive "Mark read" button per item and global "Mark all read" header action.
  - Navigates seamlessly via `actionUrl`.
- `NotificationPreferencesModal.tsx`:
  - Opened directly from the notification popover settings icon.
  - Toggles for Task Assignment, Workflow Completion, and Workflow Failure.
  - Displays explicit notice for FC-006 deferred email delivery: *"Domain verification deferred per owner acceptance; in-app feed is authoritative."* with amber `DEFERRED` badge.

---

## 3. Verification & Evidence (UPPR Rev 4.1)

### Level E1 — Static Type Safety & Build
- `npx tsc --noEmit`: 0 errors.
- ESLint: 0 warnings, 0 errors in `src/features/notifications/` and `src/lib/notifications/`.

### Level E2 — Unit & Component Tests
- `forge/src/tests/notifications/fc032-notifications.test.ts` (9 tests passing):
  - Invariant 1: Multi-tenant boundary isolation for notifications and counts.
  - Invariant 2: Self-assignment suppression prevents notifying actor.
  - Invariant 3: Idempotency keys prevent duplicate notifications.
  - Invariant 4: Delivery preference enforcement respects user opt-out.
  - Invariant 5: Mark individual notification as read.
  - Invariant 6: Mark all notifications as read.
  - Invariant 7: Workflow success notification dispatch.
  - Invariant 8: Workflow failure notification dispatch.
  - Invariant 9: No-op task update does not trigger reassignment notification.
- `forge/src/tests/notifications/fc032-popover-ui.test.tsx` (5 tests passing):
  - Renders bell button with unread count badge.
  - Opens popover and displays notification feed items.
  - Marks individual notification as read.
  - Marks all notifications as read.
  - Opens delivery preferences modal displaying FC-006 deferred email notice.

### Level E3 — Real PostgreSQL Integration & Tenant Boundary
- `forge/src/tests/notifications/fc032-notifications.realdb.test.ts` (4 tests passing):
  - Real database tenant isolation: Org A user cannot see Org B notifications.
  - Atomic task creation assignment notification in real PostgreSQL transaction.
  - Reassignment notification fires only when assignee changes.
  - Workflow terminal dispatcher delivers durable notification with deterministic idempotency.

### Browser E2E — Playwright Automated Acceptance
- `forge/src/tests/e2e/m8-journeys.spec.ts` (`PW-M8-02`):
  - Inspects bell icon in header, verifies unread count badge ("2").
  - Clicks bell, opens popover, inspects notification items.
  - Clicks check icon to mark first notification as read; verifies badge decrements to "1".
  - Clicks "Mark all read"; verifies badge disappears.
  - Opens Delivery Preferences modal; verifies toggle controls and FC-006 `DEFERRED` badge.
  - Saves preferences and validates confirmation toast.
