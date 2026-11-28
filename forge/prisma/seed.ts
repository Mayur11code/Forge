import "dotenv/config";
import { PrismaClient, Prisma, TaskStatus, TaskPriority, WorkflowExecutionStatus, StepExecutionStatus, LogLevel } from "@prisma/client";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { resolveSeedPassword } from "../src/lib/security/seed-password";
import { compileWorkflow } from "../src/lib/workflow/graph-ui/compiler";
import { computeWorkflowDefinitionHash } from "../src/lib/workflow/validation/canonical-hash";
import type { AppNode, AppEdge } from "../src/lib/workflow-types/workflow";

const connectionString = process.env.DATABASE_URL!;
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("🚀 Starting Forge seed...");

  // -----------------------------
  // CREDENTIAL RESOLUTION (S12)
  // -----------------------------
  // `resolveSeedPassword` fails closed: uses SEED_PASSWORD when set,
  // allows a fixed dev password only under explicit ALLOW_INSECURE_SEED=true
  // outside production, and throws otherwise.
  const password = resolveSeedPassword();
  const hashedPassword = await bcrypt.hash(password, 10);

  // -----------------------------
  // USERS
  // -----------------------------
  const adminUser = await prisma.user.upsert({
    where: { email: "admin@forge.com" },
    update: { password: hashedPassword },
    create: {
      email: "admin@forge.com",
      name: "Mayur Admin",
      password: hashedPassword,
    },
  });

  const memberUser = await prisma.user.upsert({
    where: { email: "member@forge.com" },
    update: { password: hashedPassword },
    create: {
      email: "member@forge.com",
      name: "Test Member",
      password: hashedPassword,
    },
  });

  const outsiderUser = await prisma.user.upsert({
    where: { email: "outsider@forge.com" },
    update: { password: hashedPassword },
    create: {
      email: "outsider@forge.com",
      name: "Outside User",
      password: hashedPassword,
    },
  });

  // M10 FC-036: Dedicated Demo Identity
  const demoUser = await prisma.user.upsert({
    where: { email: "demo@forge.com" },
    update: { password: hashedPassword },
    create: {
      email: "demo@forge.com",
      name: "Demo Lead",
      password: hashedPassword,
    },
  });

  // -----------------------------
  // ORGANIZATIONS
  // -----------------------------
  const forgeOrg = await prisma.organization.upsert({
    where: { slug: "forge-hq" },
    update: {},
    create: {
      slug: "forge-hq",
      name: "Forge HQ",
    },
  });

  const otherOrg = await prisma.organization.upsert({
    where: { slug: "other-org" },
    update: {},
    create: {
      slug: "other-org",
      name: "Other Organization",
    },
  });

  // M10 FC-036: Dedicated Demo Workspace
  const demoOrg = await prisma.organization.upsert({
    where: { slug: "forge-demo" },
    update: { name: "Forge Demonstration Workspace" },
    create: {
      slug: "forge-demo",
      name: "Forge Demonstration Workspace",
    },
  });

  // -----------------------------
  // MEMBERSHIPS
  // -----------------------------
  // Baseline forge-hq
  await prisma.membership.upsert({
    where: { userId_orgId: { userId: adminUser.id, orgId: forgeOrg.id } },
    update: { role: "ADMIN" },
    create: { userId: adminUser.id, orgId: forgeOrg.id, role: "ADMIN" },
  });

  await prisma.membership.upsert({
    where: { userId_orgId: { userId: memberUser.id, orgId: forgeOrg.id } },
    update: { role: "MEMBER" },
    create: { userId: memberUser.id, orgId: forgeOrg.id, role: "MEMBER" },
  });

  // Baseline other-org (isolation test)
  await prisma.membership.upsert({
    where: { userId_orgId: { userId: outsiderUser.id, orgId: otherOrg.id } },
    update: { role: "MEMBER" },
    create: { userId: outsiderUser.id, orgId: otherOrg.id, role: "MEMBER" },
  });

  // M10 FC-036: forge-demo Memberships
  await prisma.membership.upsert({
    where: { userId_orgId: { userId: demoUser.id, orgId: demoOrg.id } },
    update: { role: "ADMIN" },
    create: { userId: demoUser.id, orgId: demoOrg.id, role: "ADMIN" },
  });

  await prisma.membership.upsert({
    where: { userId_orgId: { userId: memberUser.id, orgId: demoOrg.id } },
    update: { role: "MEMBER" },
    create: { userId: memberUser.id, orgId: demoOrg.id, role: "MEMBER" },
  });

  // -----------------------------
  // BASELINE PROJECTS & TASKS (forge-hq)
  // -----------------------------
  const forgeCore = await prisma.project.upsert({
    where: { name_orgId: { name: "Forge Core", orgId: forgeOrg.id } },
    update: {},
    create: {
      name: "Forge Core",
      description: "Main platform and architecture for Forge",
      orgId: forgeOrg.id,
    },
  });

  const authProject = await prisma.project.upsert({
    where: { name_orgId: { name: "Auth & RBAC", orgId: forgeOrg.id } },
    update: {},
    create: {
      name: "Auth & RBAC",
      description: "Authentication and authorization system",
      orgId: forgeOrg.id,
    },
  });

  await prisma.task.createMany({
    data: [
      {
        title: "Design event-driven architecture",
        status: TaskStatus.IN_PROGRESS,
        priority: TaskPriority.HIGH,
        projectId: forgeCore.id,
        assigneeId: adminUser.id,
      },
      {
        title: "Set up optimistic UI flow",
        status: TaskStatus.TODO,
        priority: TaskPriority.HIGH,
        projectId: forgeCore.id,
        assigneeId: adminUser.id,
      },
      {
        title: "Implement RBAC middleware",
        status: TaskStatus.IN_PROGRESS,
        priority: TaskPriority.MEDIUM,
        projectId: authProject.id,
        assigneeId: adminUser.id,
      },
      {
        title: "Write permission tests",
        status: TaskStatus.TODO,
        priority: TaskPriority.LOW,
        projectId: authProject.id,
        assigneeId: memberUser.id,
      },
      {
        title: "Audit login flow",
        status: TaskStatus.DONE,
        priority: TaskPriority.MEDIUM,
        projectId: authProject.id,
        assigneeId: memberUser.id,
      },
    ],
    skipDuplicates: true,
  });

  // -----------------------------
  // M10 FC-036: DEMO PROJECTS & 8 DIVERSE TASKS (forge-demo)
  // -----------------------------
  const demoProject1 = await prisma.project.upsert({
    where: { name_orgId: { name: "Core Infrastructure & Engine", orgId: demoOrg.id } },
    update: { description: "Event bus, workflow runtime, distributed locks, and state synchronization." },
    create: {
      name: "Core Infrastructure & Engine",
      description: "Event bus, workflow runtime, distributed locks, and state synchronization.",
      orgId: demoOrg.id,
    },
  });

  const demoProject2 = await prisma.project.upsert({
    where: { name_orgId: { name: "Customer Experience Pipeline", orgId: demoOrg.id } },
    update: { description: "Product onboarding, reactive notification dispatch, and canvas studio." },
    create: {
      name: "Customer Experience Pipeline",
      description: "Product onboarding, reactive notification dispatch, and canvas studio.",
      orgId: demoOrg.id,
    },
  });

  // Helper for idempotent task upsert by title & projectId
  async function upsertDemoTask(data: {
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    projectId: string;
    assigneeId: string | null;
    completedAt?: Date | null;
  }) {
    const existing = await prisma.task.findFirst({
      where: { title: data.title, projectId: data.projectId },
    });
    if (existing) {
      return prisma.task.update({
        where: { id: existing.id },
        data: {
          description: data.description,
          status: data.status,
          priority: data.priority,
          assigneeId: data.assigneeId,
          completedAt: data.completedAt ?? null,
        },
      });
    }
    return prisma.task.create({
      data: {
        title: data.title,
        description: data.description,
        status: data.status,
        priority: data.priority,
        projectId: data.projectId,
        assigneeId: data.assigneeId,
        completedAt: data.completedAt ?? null,
      },
    });
  }

  // 8 diverse tasks spanning all 4 statuses and 3 priorities
  const dt1 = await upsertDemoTask({
    title: "Configure distributed lock TTL and lease renewal",
    description: "Tune Upstash Redis redlock lease intervals to 15s with proactive heartbeat renewal to prevent split-brain worker execution during network partitions.",
    status: TaskStatus.IN_PROGRESS,
    priority: TaskPriority.HIGH,
    projectId: demoProject1.id,
    assigneeId: demoUser.id,
  });

  const dt2 = await upsertDemoTask({
    title: "Harden transaction boundary for outbox events",
    description: "Ensure all domain event writes and outbox records commit within a single interactive PostgreSQL transaction with zero orphaned mutations.",
    status: TaskStatus.DONE,
    priority: TaskPriority.HIGH,
    projectId: demoProject1.id,
    assigneeId: demoUser.id,
    completedAt: new Date(Date.now() - 7200000),
  });

  await upsertDemoTask({
    title: "Audit SSRF private IP blocklist for HTTP action",
    description: "Verify loopback (127.0.0.1/8, ::1), cloud metadata (169.254.169.254), RFC1918 private ranges, and DNS rebinding protections are strictly enforced.",
    status: TaskStatus.DONE,
    priority: TaskPriority.HIGH,
    projectId: demoProject1.id,
    assigneeId: memberUser.id,
    completedAt: new Date(Date.now() - 14400000),
  });

  await upsertDemoTask({
    title: "Resolve canvas node reconnect glitch during fast panning",
    description: "Investigate XYFlow edge handle snapping when viewport transform changes rapidly on high-refresh displays.",
    status: TaskStatus.TODO,
    priority: TaskPriority.MEDIUM,
    projectId: demoProject1.id,
    assigneeId: null,
  });

  await upsertDemoTask({
    title: "Implement in-app notification preference switches",
    description: "Provide user settings toggles for task assignment, workflow completion, and failure alerts with optimistic persistence.",
    status: TaskStatus.DONE,
    priority: TaskPriority.LOW,
    projectId: demoProject2.id,
    assigneeId: memberUser.id,
    completedAt: new Date(Date.now() - 21600000),
  });

  await upsertDemoTask({
    title: "Add 3D DAG simulation visualizer to landing showcase",
    description: "Create Three.js physical nodes with forward execution energy pulses and reverse saga rollback waves on simulated error.",
    status: TaskStatus.DONE,
    priority: TaskPriority.MEDIUM,
    projectId: demoProject2.id,
    assigneeId: demoUser.id,
    completedAt: new Date(Date.now() - 28800000),
  });

  const dt7 = await upsertDemoTask({
    title: "Calibrate AI assistant prompt injection boundary",
    description: "Verify system prompt delimiter fencing and ensure zero unauthorized tool materialization occurs without explicit human operator approval.",
    status: TaskStatus.IN_PROGRESS,
    priority: TaskPriority.HIGH,
    projectId: demoProject2.id,
    assigneeId: demoUser.id,
  });

  const dt8 = await upsertDemoTask({
    title: "Resolve Pinecone vector tombstoning worker delay",
    description: "Asynchronous worker needs rate-limiting backoff when Pinecone vector index encounters bursts of physical attachment deletions.",
    status: TaskStatus.BLOCKED,
    priority: TaskPriority.HIGH,
    projectId: demoProject2.id,
    assigneeId: null,
  });

  // Comments on Demo Tasks
  const demoComments = [
    {
      taskId: dt1.id,
      userId: demoUser.id,
      content: "Preliminary tests with 15s lease interval reduced failover churn by 80% across cluster restarts.",
    },
    {
      taskId: dt2.id,
      userId: demoUser.id,
      content: "Verified with integration test `workflow-outbox.realdb.test.ts`. All mutations are strictly atomic.",
    },
    {
      taskId: dt7.id,
      userId: memberUser.id,
      content: "Fencing validated against prompt injection payloads in `fc028-proposal-approval.test.tsx`. Human review gate is enforced.",
    },
    {
      taskId: dt8.id,
      userId: demoUser.id,
      content: "Blocked on external API rate limit response headers. Adding exponential backoff queue for asynchronous tombstone worker.",
    },
  ];

  for (const c of demoComments) {
    const existing = await prisma.comment.findFirst({
      where: { taskId: c.taskId, content: c.content },
    });
    if (!existing) {
      await prisma.comment.create({ data: c });
    }
  }

  // Attachments on Demo Tasks
  const demoAttachments = [
    {
      taskId: dt1.id,
      name: "redis-cluster-topology.png",
      url: "https://utfs.io/f/redis-cluster-topology.png",
      size: 820000,
    },
    {
      taskId: dt2.id,
      name: "outbox-atomicity-spec.pdf",
      url: "https://utfs.io/f/outbox-atomicity-spec.pdf",
      size: 1450000,
    },
    {
      taskId: dt7.id,
      name: "agent-security-boundaries.pdf",
      url: "https://utfs.io/f/agent-security-boundaries.pdf",
      size: 980000,
    },
  ];

  for (const a of demoAttachments) {
    const existing = await prisma.attachment.findFirst({
      where: { taskId: a.taskId, name: a.name },
    });
    if (!existing) {
      await prisma.attachment.create({ data: a });
    }
  }

  // -----------------------------
  // M10 FC-036: TWO PRECONFIGURED VALID IMMUTABLE WORKFLOWS (forge-demo)
  // -----------------------------

  // WORKFLOW 1: Automated Task Triage & Alert Pipeline
  const wf1Nodes: AppNode[] = [
    {
      id: "trig_triage",
      type: "trigger",
      position: { x: 50, y: 150 },
      data: { label: "On Task Created", eventId: "task.created" },
    },
    {
      id: "act_update_task",
      type: "action",
      position: { x: 350, y: 150 },
      data: {
        label: "Auto-Assign Task",
        actionType: "task.update",
        isConfigured: true,
        isCritical: false,
        config: {
          taskId: "{{trigger.outputs.taskId}}",
          status: "IN_PROGRESS",
          priority: "HIGH",
        },
      },
    },
    {
      id: "act_post_comment",
      type: "action",
      position: { x: 650, y: 150 },
      data: {
        label: "Post Triage Comment",
        actionType: "comment.create",
        isConfigured: true,
        isCritical: false,
        config: {
          taskId: "{{trigger.outputs.taskId}}",
          content: "⚡ Forge Automation: High priority task triaged and moved to IN_PROGRESS.",
        },
      },
    },
  ];

  const wf1Edges: AppEdge[] = [
    { id: "e_triage_1", source: "trig_triage", target: "act_update_task" },
    { id: "e_triage_2", source: "act_update_task", target: "act_post_comment" },
  ];

  const wf1Compiled = compileWorkflow(wf1Nodes, wf1Edges);

  // Workflow 1 Record
  let wf1 = await prisma.workflow.findFirst({
    where: { name: "Automated Task Triage & Alert Pipeline", orgId: demoOrg.id },
  });

  if (!wf1) {
    wf1 = await prisma.workflow.create({
      data: {
        name: "Automated Task Triage & Alert Pipeline",
        description: "Triages newly created urgent tasks, assigning them to the platform lead and posting an automated confirmation comment.",
        isActive: true,
        draftRevision: 1,
        eventId: "task.created",
        uiNodes: wf1Nodes as unknown as Prisma.InputJsonValue,
        uiEdges: wf1Edges as unknown as Prisma.InputJsonValue,
        definition: wf1Compiled as unknown as Prisma.InputJsonValue,
        orgId: demoOrg.id,
      },
    });
  } else {
    wf1 = await prisma.workflow.update({
      where: { id: wf1.id },
      data: {
        isActive: true,
        eventId: "task.created",
        uiNodes: wf1Nodes as unknown as Prisma.InputJsonValue,
        uiEdges: wf1Edges as unknown as Prisma.InputJsonValue,
        definition: wf1Compiled as unknown as Prisma.InputJsonValue,
      },
    });
  }

  const wf1Hash = computeWorkflowDefinitionHash({
    snapshotSchemaVersion: 1,
    workflowId: wf1.id,
    workflowName: wf1.name,
    definition: wf1Compiled,
    actionManifest: [],
    createdAt: "demo-seed",
  });

  let wf1Version = await prisma.workflowVersion.findUnique({
    where: { workflowId_versionNumber: { workflowId: wf1.id, versionNumber: 1 } },
  });

  if (!wf1Version) {
    wf1Version = await prisma.workflowVersion.create({
      data: {
        workflowId: wf1.id,
        orgId: demoOrg.id,
        versionNumber: 1,
        name: wf1.name,
        description: wf1.description,
        eventId: "task.created",
        uiNodes: wf1Nodes as unknown as Prisma.InputJsonValue,
        uiEdges: wf1Edges as unknown as Prisma.InputJsonValue,
        definition: wf1Compiled as unknown as Prisma.InputJsonValue,
        definitionHash: wf1Hash,
        publishedById: demoUser.id,
      },
    });
  }

  await prisma.workflow.update({
    where: { id: wf1.id },
    data: { publishedVersionId: wf1Version.id },
  });

  // WORKFLOW 2: Daily Progress Digest Pipeline
  const wf2Nodes: AppNode[] = [
    {
      id: "trig_digest",
      type: "trigger",
      position: { x: 50, y: 150 },
      data: { label: "On Task Updated", eventId: "task.updated" },
    },
    {
      id: "act_gen_report",
      type: "action",
      position: { x: 350, y: 150 },
      data: {
        label: "Generate Progress Report",
        actionType: "report.generate",
        isConfigured: true,
        isCritical: false,
        config: {
          title: "Daily Execution Digest",
          userName: "Forge Automated Reporter",
        },
      },
    },
    {
      id: "act_comment_report",
      type: "action",
      position: { x: 650, y: 150 },
      data: {
        label: "Log Digest Reference",
        actionType: "comment.create",
        isConfigured: true,
        isCritical: false,
        config: {
          taskId: "{{trigger.outputs.taskId}}",
          content: "📋 Automated progress digest generated successfully.",
        },
      },
    },
  ];

  const wf2Edges: AppEdge[] = [
    { id: "e_digest_1", source: "trig_digest", target: "act_gen_report" },
    { id: "e_digest_2", source: "act_gen_report", target: "act_comment_report" },
  ];

  const wf2Compiled = compileWorkflow(wf2Nodes, wf2Edges);

  let wf2 = await prisma.workflow.findFirst({
    where: { name: "Daily Progress Digest Pipeline", orgId: demoOrg.id },
  });

  if (!wf2) {
    wf2 = await prisma.workflow.create({
      data: {
        name: "Daily Progress Digest Pipeline",
        description: "Compiles a Markdown progress report across project tasks and logs a summary comment on the milestone tracking task.",
        isActive: true,
        draftRevision: 1,
        eventId: "task.updated",
        uiNodes: wf2Nodes as unknown as Prisma.InputJsonValue,
        uiEdges: wf2Edges as unknown as Prisma.InputJsonValue,
        definition: wf2Compiled as unknown as Prisma.InputJsonValue,
        orgId: demoOrg.id,
      },
    });
  } else {
    wf2 = await prisma.workflow.update({
      where: { id: wf2.id },
      data: {
        isActive: true,
        eventId: "task.updated",
        uiNodes: wf2Nodes as unknown as Prisma.InputJsonValue,
        uiEdges: wf2Edges as unknown as Prisma.InputJsonValue,
        definition: wf2Compiled as unknown as Prisma.InputJsonValue,
      },
    });
  }

  const wf2Hash = computeWorkflowDefinitionHash({
    snapshotSchemaVersion: 1,
    workflowId: wf2.id,
    workflowName: wf2.name,
    definition: wf2Compiled,
    actionManifest: [],
    createdAt: "demo-seed",
  });

  let wf2Version = await prisma.workflowVersion.findUnique({
    where: { workflowId_versionNumber: { workflowId: wf2.id, versionNumber: 1 } },
  });

  if (!wf2Version) {
    wf2Version = await prisma.workflowVersion.create({
      data: {
        workflowId: wf2.id,
        orgId: demoOrg.id,
        versionNumber: 1,
        name: wf2.name,
        description: wf2.description,
        eventId: "task.updated",
        uiNodes: wf2Nodes as unknown as Prisma.InputJsonValue,
        uiEdges: wf2Edges as unknown as Prisma.InputJsonValue,
        definition: wf2Compiled as unknown as Prisma.InputJsonValue,
        definitionHash: wf2Hash,
        publishedById: demoUser.id,
      },
    });
  }

  await prisma.workflow.update({
    where: { id: wf2.id },
    data: { publishedVersionId: wf2Version.id },
  });

  // -----------------------------
  // M10 FC-036: PROVENANCE-TAGGED DEMO RUN HISTORY
  // -----------------------------
  // Run 1: Workflow 1 (Task Triage)
  const run1Id = `demo_run_triage_${wf1.id.slice(-6)}`;
  const run1StartedAt = new Date(Date.now() - 3600000);
  const run1CompletedAt = new Date(Date.now() - 3596000);

  const run1 = await prisma.workflowRun.upsert({
    where: { id: run1Id },
    update: {
      status: WorkflowExecutionStatus.COMPLETED,
      completedAt: run1CompletedAt,
      lastAdvancedAt: run1CompletedAt,
    },
    create: {
      id: run1Id,
      workflowId: wf1.id,
      workflowVersionId: wf1Version.id,
      status: WorkflowExecutionStatus.COMPLETED,
      context: {
        trigger: {
          eventId: "task.created",
          outputs: { taskId: dt1.id, title: dt1.title, priority: "HIGH" },
        },
        outputs: {
          act_update_task: { taskId: dt1.id, status: "IN_PROGRESS" },
          act_post_comment: { commentId: "demo_cmt_triage_01", taskId: dt1.id },
        },
        provenance: "DEMONSTRATION_FIXTURE",
      },
      contextVersion: 2,
      definitionSnapshot: {
        snapshotSchemaVersion: 1,
        workflowId: wf1.id,
        definition: wf1Compiled,
      },
      definitionHash: wf1Hash,
      startedAt: run1StartedAt,
      completedAt: run1CompletedAt,
      lastAdvancedAt: run1CompletedAt,
    },
  });

  // StepRuns for Run 1
  const step1Run = await prisma.stepRun.upsert({
    where: { runId_stepId: { runId: run1.id, stepId: "act_update_task" } },
    update: { status: StepExecutionStatus.SUCCESS },
    create: {
      runId: run1.id,
      stepId: "act_update_task",
      status: StepExecutionStatus.SUCCESS,
      attempts: 1,
      inputs: { taskId: dt1.id, status: "IN_PROGRESS" },
      outputs: { taskId: dt1.id, status: "IN_PROGRESS" },
      startedAt: run1StartedAt,
      completedAt: new Date(Date.now() - 3598500),
    },
  });

  const step2Run = await prisma.stepRun.upsert({
    where: { runId_stepId: { runId: run1.id, stepId: "act_post_comment" } },
    update: { status: StepExecutionStatus.SUCCESS },
    create: {
      runId: run1.id,
      stepId: "act_post_comment",
      status: StepExecutionStatus.SUCCESS,
      attempts: 1,
      inputs: { taskId: dt1.id, content: "⚡ Forge Automation: High priority task triaged." },
      outputs: { commentId: "demo_cmt_triage_01", taskId: dt1.id },
      startedAt: new Date(Date.now() - 3598500),
      completedAt: run1CompletedAt,
    },
  });

  // ExecutionAuditLogs for Run 1
  const run1Logs = [
    {
      id: `audit_log_${run1.id}_1`,
      runId: run1.id,
      stepId: step1Run.id,
      logLevel: LogLevel.INFO,
      eventType: "STEP_EXECUTION",
      message: "Step 'act_update_task' evaluated successfully; task status updated to IN_PROGRESS.",
      latencyMs: 1200,
    },
    {
      id: `audit_log_${run1.id}_2`,
      runId: run1.id,
      stepId: step2Run.id,
      logLevel: LogLevel.INFO,
      eventType: "STEP_EXECUTION",
      message: "Step 'act_post_comment' executed; triage confirmation published to task collaboration feed.",
      latencyMs: 850,
    },
  ];

  for (const log of run1Logs) {
    const existing = await prisma.executionAuditLog.findUnique({ where: { id: log.id } });
    if (!existing) {
      await prisma.executionAuditLog.create({ data: log });
    }
  }

  // Run 2: Workflow 2 (Progress Digest)
  const run2Id = `demo_run_digest_${wf2.id.slice(-6)}`;
  const run2StartedAt = new Date(Date.now() - 1800000);
  const run2CompletedAt = new Date(Date.now() - 1795000);

  const run2 = await prisma.workflowRun.upsert({
    where: { id: run2Id },
    update: {
      status: WorkflowExecutionStatus.COMPLETED,
      completedAt: run2CompletedAt,
      lastAdvancedAt: run2CompletedAt,
    },
    create: {
      id: run2Id,
      workflowId: wf2.id,
      workflowVersionId: wf2Version.id,
      status: WorkflowExecutionStatus.COMPLETED,
      context: {
        trigger: {
          eventId: "task.updated",
          outputs: { taskId: dt2.id, title: dt2.title },
        },
        outputs: {
          act_gen_report: { fileName: "daily-digest.md", sizeBytes: 2450 },
          act_comment_report: { commentId: "demo_cmt_digest_02", taskId: dt2.id },
        },
        provenance: "DEMONSTRATION_FIXTURE",
      },
      contextVersion: 2,
      definitionSnapshot: {
        snapshotSchemaVersion: 1,
        workflowId: wf2.id,
        definition: wf2Compiled,
      },
      definitionHash: wf2Hash,
      startedAt: run2StartedAt,
      completedAt: run2CompletedAt,
      lastAdvancedAt: run2CompletedAt,
    },
  });

  const step3Run = await prisma.stepRun.upsert({
    where: { runId_stepId: { runId: run2.id, stepId: "act_gen_report" } },
    update: { status: StepExecutionStatus.SUCCESS },
    create: {
      runId: run2.id,
      stepId: "act_gen_report",
      status: StepExecutionStatus.SUCCESS,
      attempts: 1,
      inputs: { title: "Daily Execution Digest", userName: "Forge Automated Reporter" },
      outputs: { fileName: "daily-digest.md", sizeBytes: 2450, documentUrl: "https://utfs.io/f/demo-digest.md" },
      startedAt: run2StartedAt,
      completedAt: new Date(Date.now() - 1797500),
    },
  });

  const step4Run = await prisma.stepRun.upsert({
    where: { runId_stepId: { runId: run2.id, stepId: "act_comment_report" } },
    update: { status: StepExecutionStatus.SUCCESS },
    create: {
      runId: run2.id,
      stepId: "act_comment_report",
      status: StepExecutionStatus.SUCCESS,
      attempts: 1,
      inputs: { taskId: dt2.id, content: "📋 Automated progress digest generated successfully." },
      outputs: { commentId: "demo_cmt_digest_02", taskId: dt2.id },
      startedAt: new Date(Date.now() - 1797500),
      completedAt: run2CompletedAt,
    },
  });

  const run2Logs = [
    {
      id: `audit_log_${run2.id}_1`,
      runId: run2.id,
      stepId: step3Run.id,
      logLevel: LogLevel.INFO,
      eventType: "STEP_EXECUTION",
      message: "Step 'act_gen_report' synthesized markdown summary from active milestone tasks.",
      latencyMs: 1400,
    },
    {
      id: `audit_log_${run2.id}_2`,
      runId: run2.id,
      stepId: step4Run.id,
      logLevel: LogLevel.INFO,
      eventType: "STEP_EXECUTION",
      message: "Step 'act_comment_report' attached execution artifact reference to milestone task.",
      latencyMs: 920,
    },
  ];

  for (const log of run2Logs) {
    const existing = await prisma.executionAuditLog.findUnique({ where: { id: log.id } });
    if (!existing) {
      await prisma.executionAuditLog.create({ data: log });
    }
  }

  // -----------------------------
  // M10 FC-036: NOTIFICATION PREFERENCES & FEED
  // -----------------------------
  await prisma.notificationPreference.upsert({
    where: { orgId_userId: { orgId: demoOrg.id, userId: demoUser.id } },
    update: {
      taskAssigned: true,
      workflowSuccess: true,
      workflowFailed: true,
      emailEnabled: false,
    },
    create: {
      orgId: demoOrg.id,
      userId: demoUser.id,
      taskAssigned: true,
      workflowSuccess: true,
      workflowFailed: true,
      emailEnabled: false,
    },
  });

  const demoNotifications = [
    {
      idempotencyKey: `demo_notif_${demoOrg.id}_task_assign`,
      orgId: demoOrg.id,
      recipientUserId: demoUser.id,
      type: "TASK_ASSIGNED",
      title: "Task Assigned",
      body: "You have been assigned to 'Configure distributed lock TTL and lease renewal'.",
      actionUrl: `/org/${demoOrg.slug}/tasks`,
      isRead: false,
    },
    {
      idempotencyKey: `demo_notif_${demoOrg.id}_wf_success`,
      orgId: demoOrg.id,
      recipientUserId: demoUser.id,
      type: "WORKFLOW_SUCCESS",
      title: "Workflow Completed",
      body: "Automated Task Triage & Alert Pipeline executed successfully.",
      actionUrl: `/org/${demoOrg.slug}/runs/${run1.id}`,
      isRead: true,
      readAt: new Date(Date.now() - 3500000),
    },
  ];

  for (const notif of demoNotifications) {
    await prisma.notification.upsert({
      where: { idempotencyKey: notif.idempotencyKey },
      update: {},
      create: notif,
    });
  }

  // -----------------------------
  // M10 FC-036: SECURITY AUDIT EVENTS (forge-demo)
  // -----------------------------
  const secEvents = [
    {
      orgId: demoOrg.id,
      actorUserId: demoUser.id,
      eventType: "SESSION_ESTABLISHED",
      entityType: "UserSession",
      entityId: demoUser.id,
      status: "SUCCESS",
      message: "Demonstration lead authenticated via secure bcrypt credentials.",
      ipAddress: "127.0.0.1",
    },
    {
      orgId: demoOrg.id,
      actorUserId: demoUser.id,
      eventType: "WORKFLOW_PUBLISHED",
      entityType: "WorkflowVersion",
      entityId: wf1Version.id,
      status: "SUCCESS",
      message: "Published immutable version 1 for 'Automated Task Triage & Alert Pipeline'.",
      ipAddress: "127.0.0.1",
    },
  ];

  for (const sec of secEvents) {
    const existing = await prisma.securityAuditEvent.findFirst({
      where: { orgId: sec.orgId, eventType: sec.eventType, entityId: sec.entityId },
    });
    if (!existing) {
      await prisma.securityAuditEvent.create({ data: sec });
    }
  }

  console.log("-----------------------------------------");
  console.log("✅ Forge seed complete!");
  console.log("");
  console.log("🧪 DEMO ENVIRONMENT (FC-036):");
  console.log("DEMO USER: demo@forge.com");
  console.log("DEMO ORG : forge-demo (Forge Demonstration Workspace)");
  console.log("PROJECTS : 2 distinct projects ('Core Infrastructure & Engine', 'Customer Experience Pipeline')");
  console.log("TASKS    : 8 diverse tasks (TODO, IN_PROGRESS, DONE, BLOCKED across LOW, MEDIUM, HIGH)");
  console.log("WORKFLOWS: 2 valid published immutable workflows with execution canvas schemas");
  console.log("HISTORY  : Provenance-tagged demonstration run records & execution audit logs");
  console.log("");
  console.log("🧪 OTHER TEST ACCOUNTS:");
  console.log("ADMIN    → admin@forge.com (forge-hq)");
  console.log("MEMBER   → member@forge.com (forge-hq, forge-demo)");
  console.log("OUTSIDER → outsider@forge.com (other-org)");
  console.log("-----------------------------------------");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
