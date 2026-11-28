# Forge Release 1 — Comprehensive Operator User Guide
**Milestone:** M10  
**Assignment:** FC-038  
**Applicable Release:** Release 1 (Developer Edition / Team Preview)  
**Target Audience:** Workspace Administrators, Project Managers, and Engineers  

---

## 1. Overview & Architecture Philosophy

Forge combines collaborative project management (projects, tasks, comments, file attachments) with a resilient DAG workflow orchestration engine and a human-in-the-loop autonomous AI work assistant.

### Key Architectural Invariants
- **Multi-Tenant Isolation:** Every organization (`Organization`) is strictly isolated. All operations verify session permissions (`ADMIN`, `MANAGER`, `MEMBER`) against trusted server context.
- **Durable Workflows with Saga Compensation:** DAG workflows advance step-by-step through a transactional outbox. If a step fails, the engine triggers backward saga compensation to safely revert or tombstone prior mutations.
- **Supercharged AI with Human Oversight:** The AI assistant operates under the principle: *"The LLM proposes, the operator disposes."* Critical write operations are parked as structured proposals requiring explicit human confirmation.

---

## 2. 15 Core Operator Workflows

### Workflow 1: Account Registration & Organization Onboarding
- **Routes:** `/signup` &rarr; `/onboarding` &rarr; `/org/[orgId]/dashboard`
- **Steps:**
  1. Navigate to `/signup`.
  2. Enter your Name, Email, Password, and Password Confirmation.
  3. Click **Create Account**.
  4. Upon successful registration, you are redirected to `/onboarding`.
  5. Enter your Organization Name (a URL-safe slug is generated automatically).
  6. Click **Create Organization**. You land on the organization dashboard as an `ADMIN`.

### Workflow 2: Workspace Switching & Multi-Organization Navigation
- **Routes:** `/select-org`, Global Navigation Dock
- **Steps:**
  1. Access the Organization Switcher via the header dock dropdown or navigate directly to `/select-org`.
  2. The switcher displays all organizations where your account holds an active membership.
  3. Select any organization to switch context. The application verifies your role and updates the active URL to `/org/[orgId]/dashboard`.

### Workflow 3: Project Creation & Portfolio Management
- **Routes:** `/org/[orgId]/projects`, `/org/[orgId]/projects/new`
- **Steps:**
  1. From the sidebar, click **Projects**.
  2. Click **New Project** (`/projects/new`).
  3. Enter the Project Name (must be unique within the organization) and an optional Markdown description.
  4. Click **Create Project**. The project appears in the project portfolio grid.

### Workflow 4: Task Creation, Status Updates & Priority Tagging
- **Routes:** `/org/[orgId]/tasks`, `/org/[orgId]/projects/[projectId]`
- **Steps:**
  1. Navigate to **Tasks** from the sidebar or select a project from the portfolio.
  2. Click **New Task** or use the inline quick-create control.
  3. Provide Title, Description, Priority (`LOW`, `MEDIUM`, `HIGH`), and Assignee (must be an active organization member).
  4. Update task status by selecting one of four canonical states: `TODO`, `IN_PROGRESS`, `DONE`, `BLOCKED`.

### Workflow 5: Markdown Collaboration & Team Discussion Comments
- **Routes:** `/org/[orgId]/projects/[projectId]/tasks/[taskId]`
- **Steps:**
  1. Open any task detail view.
  2. Scroll to the **Comments** section.
  3. Enter comments formatted in standard GitHub Flavored Markdown (headings, code blocks, checklists, bold/italic).
  4. Click **Post Comment**. Comments are ordered chronologically with author attribution and timestamps.

### Workflow 6: File Attachments & Secure Transactional Deletion
- **Routes:** `/org/[orgId]/projects/[projectId]/tasks/[taskId]`
- **Steps:**
  1. On the task detail view, locate the **Attachments** section.
  2. Upload files via the UploadThing file uploader. Uploaded files are immediately indexed and available for download.
  3. To remove an attachment, click the delete icon.
  4. An in-situ confirmation dialog appears. Confirm deletion.
  5. The database record is immediately tombstoned, storage quota is decremented, vector search visibility is revoked instantly, and cloud storage cleanup is queued via background outbox.

### Workflow 7: Team Member Invitations & RBAC Roles
- **Routes:** `/org/[orgId]/members`, `/invite/[token]`
- **Steps:**
  1. As an `ADMIN`, click **Members** in the sidebar.
  2. Click **Invite Member**.
  3. Enter the invitee's email address and select their Role:
     - `ADMIN`: Full workspace control, member management, API keys, and workflow publishing.
     - `MANAGER`: Project creation, task assignment, and workflow execution.
     - `MEMBER`: Task editing, comment posting, and workflow run inspection.
  4. Generate and share the invitation link. The invitee clicks the link, accepts, and joins the workspace immediately.

### Workflow 8: Visual DAG Workflow Authoring on React Flow Canvas
- **Routes:** `/org/[orgId]/workflows`, `/org/[orgId]/workflows/new`, `/org/[orgId]/workflows/[workflowId]`
- **Steps:**
  1. Click **Workflows** in the sidebar.
  2. Click **New Workflow**.
  3. On the React Flow canvas, drag trigger nodes and action nodes onto the grid.
  4. Connect nodes by dragging edge handles from parent output ports to child input ports.
  5. The visual builder validates graph connectivity, cyclicity (must be a valid DAG), and required inputs.

### Workflow 9: Workflow Action Configuration & Semantic Version Pinning
- **Routes:** `/org/[orgId]/workflows/[workflowId]`
- **Steps:**
  1. Click on any action node in the workflow canvas to open the node configuration drawer.
  2. Select an action from the canonical registry (e.g., `task.create`, `task.update`, `comment.create`, `report.generate`, `http.request`).
  3. Core actions are pinned to strict semantic versions (e.g., `@1.0.0`) to guarantee deterministic execution across platform upgrades.
  4. Configure parameter mappings using JSON or variable interpolation from upstream step outputs.

### Workflow 10: Zero-Write Workflow Testing & Dry-Run Simulation
- **Routes:** `/org/[orgId]/workflows/[workflowId]`
- **Steps:**
  1. Before publishing, click **Test Run / Simulate** in the workflow canvas header.
  2. The simulation engine evaluates the DAG, validates node contracts, and resolves input mappings.
  3. **Guaranteed Zero-Write:** Real database tables (`Task`, `WorkflowRun`, `Comment`) receive zero writes during simulation.
  4. Inspect the simulation results drawer to verify outputs, condition branch resolutions, and latency estimates.

### Workflow 11: Workflow Publication & Canonical Definition Hashing
- **Routes:** `/org/[orgId]/workflows/[workflowId]`
- **Steps:**
  1. When satisfied with the workflow design, click **Publish Version**.
  2. The engine compiles the React Flow graph into a canonical workflow definition snapshot.
  3. A cryptographic SHA-256 hash (`definitionHash`) is computed and stamped on the version.
  4. Once published, the version is **strictly immutable** — protected by PostgreSQL database triggers that reject any modification.

### Workflow 12: Inspecting Run History & Step Diagnostics
- **Routes:** `/org/[orgId]/runs`, `/org/[orgId]/runs/[runId]`
- **Steps:**
  1. Click **Runs** in the sidebar.
  2. The Runs Table displays execution history with run status (`COMPLETED`, `RUNNING`, `FAILED`, `ROLLED_BACK`), duration, and trigger source.
  3. Click any run to inspect the **Run Inspector**:
     - Step timeline showing sequential/parallel execution order.
     - Per-step status, latency, and retry counts.
     - Collapsible JSON viewers for step input payloads and output data.
     - Execution audit receipts and compensation records if rollback occurred.

### Workflow 13: Conversational AI Work Assistant & Proposal Confirmation
- **Routes:** `/org/[orgId]/ai`
- **Steps:**
  1. Click **AI Assistant** in the sidebar.
  2. Enter natural language instructions (e.g., *"Create a high-priority bug task for authentication redirect and assign it to Demo Lead"*).
  3. The agent analyzes the request, queries project context via RAG, and generates a structured proposal.
  4. Non-critical queries execute directly; critical mutations (e.g., creating tasks, publishing workflows) are displayed with a **Review & Confirm** banner.
  5. Click **Confirm** to execute the proposal safely, or **Decline** to cancel.

### Workflow 14: Security & Execution Audit Log Inspection
- **Routes:** `/org/[orgId]/audit`
- **Steps:**
  1. Click **Audit Logs** in the sidebar.
  2. Review the unified audit stream combining `SecurityAuditEvent` and `ExecutionAuditLog`.
  3. Filter by category (e.g., `AUTH`, `WORKFLOW`, `SECURITY`, `TASK`) or search by actor.
  4. Click any log row to open the structured payload inspector. Sensitive fields (passwords, tokens, API keys, authorization headers) are automatically redacted.

### Workflow 15: In-App Notification Feed & Preference Management
- **Routes:** Application Header Bell Icon, `/org/[orgId]/settings`
- **Steps:**
  1. Click the notification bell icon in the top header. The badge shows the count of unread notifications.
  2. Review recent alerts for task assignments, workflow run completions, and system events.
  3. Click on individual items to mark them as read, or click **Mark All as Read**.
  4. To manage delivery preferences, click **Settings** &rarr; **Notifications** and toggle preferred notification channels.

---

## 3. Truthful Release Status & Feature Boundaries

| Feature Subsystem | Status in Release 1 | Operational Detail |
|---|:---:|---|
| **Authentication** | Active (Credentials) | Standard email/password registration and login. Google OAuth is deferred pending schema extension. |
| **Workspace & RBAC** | Active | Organizations, memberships, invitations, and role-based access control (`ADMIN`, `MANAGER`, `MEMBER`). |
| **Project & Task Management** | Active | Full task CRUD, markdown collaboration, priority/status management, and transactional file attachments. |
| **Visual Workflow Engine** | Active | React Flow canvas, action versioning, zero-write simulation, and PostgreSQL immutable version triggers. |
| **Execution Engine & Saga Rollbacks** | Active | Step execution, transactional outbox dispatch via QStash, forward retries, and backward compensation. |
| **AI Assistant Runtime** | Active | Chat sessions, RAG retrieval, intent classification, and human-in-the-loop proposal confirmation. |
| **Audit Log Viewer** | Active | Unified security and workflow audit stream with automatic credential redaction and filtering. |
| **In-App Notifications** | Active | Real-time and durable in-app notifications with read status and preference toggles. |
| **Commercial Billing (Razorpay)** | Decommissioned | Checkout UX and order APIs decommissioned. App operates in unrestricted Developer Edition / Team Preview. |
| **External Email Delivery (Resend)** | Deferred | Outbound SMTP deferred pending custom domain DNS setup. Internal notifications capture all events. |
