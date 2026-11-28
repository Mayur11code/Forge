# Forge Release 1 — Evaluator Demonstration Walkthrough (3–5 Minutes)

**Milestone:** M10  
**Assignment:** FC-036  
**Target Organization:** `forge-demo` (`Forge Demonstration Workspace`)  
**Primary Evaluator Account:** `demo@forge.com`  
**Expected Runtime:** 3 to 5 minutes  
**Prerequisites:** Local or hosted Forge instance running (`npm run dev`), database seeded (`npm run seed:demo`).  

---

## 1. Quick Environment Ignition (< 1 Minute)

To set up the demonstration environment locally:

```bash
# Set seed password and seed the deterministic demonstration fixtures
$env:SEED_PASSWORD = "ForgeDemoSeed123!"    # PowerShell
# export SEED_PASSWORD="ForgeDemoSeed123!"  # Linux / macOS

npm run seed:demo
npm run dev
```

The application is now accessible at `http://localhost:3000`.

---

## 2. Step-by-Step 3–5 Minute Evaluation Tour

```mermaid
flowchart LR
    A["1. Login & Landing<br/>/login"] --> B["2. Work Management<br/>/org/forge-demo/tasks"]
    B --> C["3. Studio & Visual DAG<br/>/org/forge-demo/workflows"]
    C --> D["4. Run Center<br/>/org/forge-demo/runs"]
    D --> E["5. AI Assistant<br/>/org/forge-demo/ai"]
    E --> F["6. Audit & Notifications<br/>/org/forge-demo/audit"]
```

---

### Step 1: Product Entry & Authentication (0:00 – 0:45)
1. **Navigate to:** `http://localhost:3000/login`
2. **Enter Credentials:**
   - **Email:** `demo@forge.com`
   - **Password:** The password supplied during seed (e.g., `ForgeDemoSeed123!` or local default).
3. **Observe:**
   - Successful authentication redirects to `/router` &rarr; automatically landing on the primary organization: `/org/forge-demo/dashboard`.
   - The top navigation displays the organization switcher (`Forge Demonstration Workspace`), the notification bell, and user profile.
   - The sidebar displays the **Team Preview** badge indicating unrestricted Release 1 access with zero commercial paywalls.

---

### Step 2: Project & Task Lifecycle (0:45 – 1:30)
1. **Navigate to:** `http://localhost:3000/org/forge-demo/projects`
   - Notice the two seeded projects:
     - *Core Infrastructure & Engine* (Platform services, event bus, distributed locks)
     - *Customer Experience Pipeline* (Onboarding, reactive notification dispatch, canvas studio)
2. **Navigate to:** `http://localhost:3000/org/forge-demo/tasks`
   - Observe the 8 diverse seeded tasks covering all 4 workflow statuses (`TODO`, `IN_PROGRESS`, `DONE`, `BLOCKED`) and priorities (`LOW`, `MEDIUM`, `HIGH`).
3. **Interactive Transition:**
   - Click on the task *"Configure distributed lock TTL and lease renewal"*.
   - View its rich markdown description, existing comment history, and attached file `redis-cluster-topology.png`.
   - Update its status from `IN_PROGRESS` to `DONE` using the interactive status dropdown.
   - Observe immediate UI update and persistence.

---

### Step 3: Visual Workflow Studio & Zero-Write Simulation (1:30 – 2:30)
1. **Navigate to:** `http://localhost:3000/org/forge-demo/workflows`
   - Notice the two preconfigured, active, published workflows:
     - *Automated Task Triage & Alert Pipeline*
     - *Daily Progress Digest Pipeline*
2. **Open Workflow Editor:**
   - Click on *Automated Task Triage & Alert Pipeline*.
   - Inspect the interactive DAG canvas:
     - Trigger Node: `task.created` (On Task Created)
     - Action Node 1: `task.update` (Auto-Assign Task & Set IN_PROGRESS)
     - Action Node 2: `comment.create` (Post Triage Comment to Task Feed)
   - Click any node to open the **Node Configuration Drawer**:
     - Inspect variable auto-mapping templates: `{{trigger.outputs.taskId}}`.
3. **Test Zero-Write Simulation:**
   - Open the **Test-Run Drawer** in the canvas header.
   - Click **Run Simulation**.
   - Observe the step-by-step dry-run execution: input parameters evaluate against mock payloads without writing any real records to PostgreSQL.

---

### Step 4: Run Center Diagnostics & Operator Controls (2:30 – 3:15)
1. **Navigate to:** `http://localhost:3000/org/forge-demo/runs`
   - View the execution history table showing recent runs across all organization workflows.
   - Notice the seeded demonstration run marked `COMPLETED` with explicit provenance metadata.
2. **Open Run Execution Canvas:**
   - Click on the recent triage run.
   - Inspect the visual DAG node execution states (green border indicating successful execution).
   - Click on `act_update_task` to open the **Step Inspector Drawer**:
     - View exact inputs and outputs.
     - Verify secret redaction (no credentials or tokens leaked).
     - Inspect step execution latency and timing breakdown.

---

### Step 5: Conversational AI Assistant & Human Approval Flow (3:15 – 4:15)
1. **Navigate to:** `http://localhost:3000/org/forge-demo/ai`
2. **Interactive Query:**
   - In the chat input, prompt:
     `"Summarize the open tasks in the Core Infrastructure project and check if any are blocked."`
   - Observe the response generated using organization-scoped context (RAG) referencing the actual project tasks.
3. **Tool Proposal & Human Review Gate:**
   - Prompt:
     `"Create a workflow that notifies the team when a critical task is blocked."`
   - Observe the assistant propose a workflow modification.
   - Notice the **Diff / Review Card**: the proposal does NOT mutate the database automatically. It requires explicit operator review (`Approve & Apply` or `Reject`).
   - The security boundary strictly prevents autonomous database mutations without human consent.

---

### Step 6: Security Audit Log & In-App Notifications (4:15 – 5:00)
1. **Navigate to:** `http://localhost:3000/org/forge-demo/audit`
   - View the tenant-isolated audit log feed:
     - Workflow step executions.
     - Security audit events (e.g., authentication, workflow publication).
     - Filter by category (`WORKFLOW_EXECUTION`, `SECURITY_EVENT`) or status (`SUCCESS`).
2. **Inspect Notifications:**
   - Click the Notification Bell icon in the header.
   - View actionable in-app notifications (e.g., task assignment and workflow completion alerts).
   - Mark an unread notification as read and notice the unread count update immediately.

---

## 3. Truthful Architecture & Boundary Disclosures

During this demonstration, observe Forge's honest production boundaries:
- **Zero Decorative Paywalls:** Commercial checkout affordances have been cleanly decommissioned. The workspace operates under Release 1 Developer Preview.
- **Strict Multi-Tenant Isolation:** Logging in as `outsider@forge.com` (`other-org`) shows zero access to `forge-demo` projects, tasks, workflows, or audit logs.
- **Deferred External Dispatch:** The invitation flow creates cryptographic tokens usable at `/invite/[token]`; external SMTP dispatch via Resend is deferred pending custom DNS verification.
- **Zero Fake Mock Side Effects:** Execution logs and artifacts distinguish live runs from seeded fixtures.
