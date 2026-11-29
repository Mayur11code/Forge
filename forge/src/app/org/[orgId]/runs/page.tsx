// src/app/org/[orgId]/runs/page.tsx
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { db } from "@/lib/prisma/db";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import RunsTable, { type RunTableRow } from "@/features/organizations/components/RunsTable";
import { extractTriggerSource } from "@/features/organizations/components/run-utils";
import type { WorkflowExecutionStatus } from "@prisma/client";

interface RunsPageProps {
  params: Promise<{
    orgId: string;
  }>;
  searchParams?: Promise<{
    page?: string;
    status?: string;
    workflowId?: string;
  }>;
}

export const dynamic = "force-dynamic";

export default async function OrganizationRunsPage({
  params,
  searchParams,
}: RunsPageProps) {
  const { orgId } = await params;
  const sParams = (await searchParams) ?? {};

  const access = await getOrgAccess(orgId);
  if (!access) {
    notFound();
  }

  const rawPage = parseInt(sParams.page ?? "1", 10);
  const currentPage = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage;
  const pageSize = 15;

  const statusFilter = sParams.status?.trim();
  const workflowFilter = sParams.workflowId?.trim();

  // Validate status against valid enum if provided
  const validStatuses: string[] = [
    "PENDING",
    "RUNNING",
    "COMPLETED",
    "FAILED",
    "ROLLING_BACK",
    "ROLLED_BACK",
    "REQUIRES_INTERVENTION",
    "CANCELLED",
  ];
  const validatedStatus =
    statusFilter && validStatuses.includes(statusFilter)
      ? (statusFilter as WorkflowExecutionStatus)
      : undefined;

  // Tenant-scoped where clause
  const where = {
    workflow: {
      organization: {
        id: access.organization.id,
      },
      ...(workflowFilter ? { id: workflowFilter } : {}),
    },
    ...(validatedStatus ? { status: validatedStatus } : {}),
  };

  const [runs, totalCount, workflows] = await Promise.all([
    db.workflowRun.findMany({
      where,
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      skip: (currentPage - 1) * pageSize,
      take: pageSize,
      include: {
        workflow: {
          select: {
            id: true,
            name: true,
            eventId: true,
          },
        },
        stepRuns: {
          select: {
            id: true,
          },
        },
        triggerDispatch: {
          include: {
            domainEvent: {
              select: {
                eventType: true,
                originType: true,
              },
            },
          },
        },
      },
    }),
    db.workflowRun.count({ where }),
    db.workflow.findMany({
      where: {
        organization: {
          id: access.organization.id,
        },
      },
      select: {
        id: true,
        name: true,
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const formattedRuns: RunTableRow[] = runs.map((run) => {
    const triggerInfo = extractTriggerSource(run);

    let durationMs: number | null = null;
    const startMs = new Date(run.startedAt).getTime();
    if (run.completedAt) {
      const endMs = new Date(run.completedAt).getTime();
      durationMs = Math.max(0, endMs - startMs);
    }

    return {
      id: run.id,
      workflowId: run.workflow.id,
      workflowName: run.workflow.name,
      status: run.status,
      triggerSource: triggerInfo.label,
      startedAt: run.startedAt.toISOString(),
      completedAt: run.completedAt?.toISOString() ?? null,
      durationMs,
      stepCount: run.stepRuns.length,
    };
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Workflow Runs
            </h1>
            <span className="text-xs font-medium text-zinc-400 bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded-md">
              {totalCount} total
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Organization-wide execution history, step timelines, and operator diagnostics for{" "}
            <span className="text-zinc-200 font-medium">{access.organization.name}</span>.
          </p>
        </div>
      </div>

      {/* Runs Table Wrapper */}
      <Suspense fallback={<div className="p-8 text-center text-xs text-zinc-500">Loading executions...</div>}>
        <RunsTable
          orgId={orgId}
          runs={formattedRuns}
          totalCount={totalCount}
          currentPage={currentPage}
          pageSize={pageSize}
          statusFilter={statusFilter}
          workflowFilter={workflowFilter}
          workflows={workflows}
        />
      </Suspense>
    </div>
  );
}
