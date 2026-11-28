import { notFound } from "next/navigation";
import { db } from "@/lib/prisma/db";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import type { AppNode, AppEdge } from "@/lib/workflow-types/workflow";
import WorkflowRunDashboard from "@/features/organizations/components/workflow/WorkflowRunDashboard";
import type { StepRunDetail } from "@/features/organizations/components/workflow/StepInspectorDrawer";
import { verifyWorkflowSnapshotIntegrity } from "@/lib/workflow/validation/canonical-hash";

interface RunPageProps {
  params: Promise<{
    orgId: string;
    runId: string;
  }>;
}

export default async function WorkflowRunPage({ params }: RunPageProps) {
  const { runId, orgId } = await params;

  const access = await getOrgAccess(orgId);
  if (!access) {
    notFound();
  }

  const run = await db.workflowRun.findFirst({
    where: {
      id: runId,
      workflow: {
        organization: {
          id: access.organization.id,
        },
      },
    },
    include: {
      workflow: true,
      stepRuns: true,
    },
  });

  if (!run) {
    console.log(`Run ${runId} not found for org ${orgId}`);
    notFound();
  }

  // Fetch workflowVersion if referenced
  const workflowVersion = run.workflowVersionId
    ? await db.workflowVersion.findUnique({
        where: { id: run.workflowVersionId },
      })
    : null;

  // Cryptographic snapshot verification
  const snapshotVerification = run.definitionSnapshot
    ? verifyWorkflowSnapshotIntegrity(run.definitionSnapshot, run.definitionHash)
    : null;

  const isSnapshotTampered = Boolean(
    run.definitionSnapshot && snapshotVerification && !snapshotVerification.valid
  );

  // Layout resolution: pinned workflowVersion > workflow draft > reconstructed from snapshot
  let rawNodes: AppNode[] =
    ((workflowVersion?.uiNodes ?? run.workflow.uiNodes) as unknown as AppNode[]) ?? [];
  let rawEdges: AppEdge[] =
    ((workflowVersion?.uiEdges ?? run.workflow.uiEdges) as unknown as AppEdge[]) ?? [];

  // O(1) status lookup
  const statusMap = new Map(run.stepRuns.map((sr) => [sr.stepId, sr.status]));

  // Fallback: If no uiNodes exist, synthesize nodes and edges from snapshot definition steps
  if ((!rawNodes || rawNodes.length === 0) && snapshotVerification?.valid) {
    const steps = snapshotVerification.snapshot.definition.steps;
    const stepEntries = Object.entries(steps);

    rawNodes = stepEntries.map(([id, step], idx): AppNode => {
      if (step.kind === "TRIGGER") {
        return {
          id,
          type: "trigger",
          position: { x: 250, y: 100 + idx * 160 },
          data: {
            label: step.action || id,
            eventId: (step.config?.eventId as string) ?? null,
            executionStatus: statusMap.get(id),
          },
        };
      } else {
        return {
          id,
          type: "action",
          position: { x: 250, y: 100 + idx * 160 },
          data: {
            label: step.action || id,
            actionType: step.action,
            config: step.config ?? {},
            isConfigured: true,
            isCritical: Boolean(step.isCritical),
            executionStatus: statusMap.get(id),
          },
        };
      }
    });

    rawEdges = [];
    stepEntries.forEach(([id, step]) => {
      (step.dependsOn || []).forEach((depId) => {
        rawEdges.push({
          id: `e-${depId}-${id}`,
          source: depId,
          target: id,
          type: "execution",
        });
      });
    });
  }

  // Hydrate executionStatus onto nodes
  const hydratedNodes = rawNodes.map(<T extends AppNode>(node: T): T => {
    const executionStatus = statusMap.get(node.id);
    if (!executionStatus) {
      return node;
    }

    return {
      ...node,
      data: {
        ...node.data,
        executionStatus,
      },
    };
  });

  // Construct structured step run details for timeline & drawer
  const stepDetails: StepRunDetail[] = run.stepRuns.map((sr) => {
    const started = sr.startedAt ? new Date(sr.startedAt).getTime() : null;
    const completed = sr.completedAt ? new Date(sr.completedAt).getTime() : null;
    const durationMs = started && completed ? completed - started : null;

    const matchingNode = rawNodes.find((n) => n.id === sr.stepId);
    const nodeActionType =
      matchingNode && matchingNode.type === "action"
        ? (matchingNode.data as { actionType?: string }).actionType
        : undefined;
    const stepDef = snapshotVerification?.valid
      ? snapshotVerification.snapshot.definition.steps[sr.stepId]
      : undefined;

    return {
      id: sr.id,
      stepId: sr.stepId,
      status: sr.status,
      label: matchingNode?.data?.label ?? stepDef?.action ?? sr.stepId,
      actionId: nodeActionType ?? stepDef?.action ?? undefined,
      kind: matchingNode
        ? matchingNode.type === "trigger"
          ? "TRIGGER"
          : "ACTION"
        : stepDef?.kind ?? "ACTION",
      attempts: sr.attempts,
      compensationAttempts: sr.compensationAttempts,
      inputs: sr.inputs,
      outputs: sr.outputs,
      error: sr.error,
      startedAt: sr.startedAt ? sr.startedAt.toISOString() : null,
      completedAt: sr.completedAt ? sr.completedAt.toISOString() : null,
      durationMs,
    };
  });

  return (
    <WorkflowRunDashboard
      runId={run.id}
      orgId={access.organization.id}
      workflowName={run.workflow.name}
      initialNodes={hydratedNodes}
      initialEdges={rawEdges}
      initialStatus={run.status}
      initialStepRuns={stepDetails}
      userRole={access.membership.role}
      snapshotTampered={isSnapshotTampered}
    />
  );
}
