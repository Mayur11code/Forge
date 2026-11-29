// src/features/organizations/components/dashboard/PrioritySection.tsx
import React from "react";
import Link from "next/link";
import { db } from "@/lib/prisma/db";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { notFound } from "next/navigation";
import PriorityChart from "./PriorityChart";
import { ArrowRight } from "lucide-react";

export default async function PrioritySection({
  orgSlug,
}: {
  orgSlug: string;
}) {
  const access = await getOrgAccess(orgSlug);
  if (!access) notFound();

  const orgId = access.organization.id;

  const [priorityRaw, statusRaw, runStatusRaw, activeWorkflowsCount] = await Promise.all([
    db.task.groupBy({
      by: ["priority"],
      where: { project: { orgId } },
      _count: { priority: true },
    }),
    db.task.groupBy({
      by: ["status"],
      where: { project: { orgId } },
      _count: { status: true },
    }),
    db.workflowRun.groupBy({
      by: ["status"],
      where: { workflow: { orgId } },
      _count: { status: true },
    }),
    db.workflow.count({
      where: { orgId, isActive: true },
    }),
  ]);

  const priorityMap: Record<"LOW" | "MEDIUM" | "HIGH", number> = {
    LOW: 0,
    MEDIUM: 0,
    HIGH: 0,
  };
  priorityRaw.forEach((item) => {
    if (item.priority in priorityMap) {
      priorityMap[item.priority as keyof typeof priorityMap] = item._count.priority;
    }
  });

  const chartData: { name: string; value: number; priorityKey: "LOW" | "MEDIUM" | "HIGH" }[] = [
    { name: "Low", value: priorityMap.LOW, priorityKey: "LOW" },
    { name: "Medium", value: priorityMap.MEDIUM, priorityKey: "MEDIUM" },
    { name: "High", value: priorityMap.HIGH, priorityKey: "HIGH" },
  ];

  const statusMap: Record<"TODO" | "IN_PROGRESS" | "BLOCKED" | "DONE", number> = {
    TODO: 0,
    IN_PROGRESS: 0,
    BLOCKED: 0,
    DONE: 0,
  };
  let totalTasksCount = 0;
  statusRaw.forEach((item) => {
    if (item.status in statusMap) {
      statusMap[item.status as keyof typeof statusMap] = item._count.status;
      totalTasksCount += item._count.status;
    }
  });

  let completedRuns = 0;
  let runningRuns = 0;
  let failedRuns = 0;
  let rollbackRuns = 0;
  let totalRunsCount = 0;

  runStatusRaw.forEach((item) => {
    totalRunsCount += item._count.status;
    if (item.status === "COMPLETED") completedRuns += item._count.status;
    else if (item.status === "RUNNING") runningRuns += item._count.status;
    else if (item.status === "FAILED" || item.status === "REQUIRES_INTERVENTION") failedRuns += item._count.status;
    else if (item.status === "ROLLING_BACK" || item.status === "ROLLED_BACK") rollbackRuns += item._count.status;
  });

  const pipelineStages = [
    { label: "Todo", count: statusMap.TODO, color: "bg-zinc-600", dotColor: "bg-zinc-400", pct: totalTasksCount > 0 ? Math.round((statusMap.TODO / totalTasksCount) * 100) : 0 },
    { label: "In Progress", count: statusMap.IN_PROGRESS, color: "bg-blue-600", dotColor: "bg-blue-400", pct: totalTasksCount > 0 ? Math.round((statusMap.IN_PROGRESS / totalTasksCount) * 100) : 0 },
    { label: "Blocked", count: statusMap.BLOCKED, color: "bg-rose-600", dotColor: "bg-rose-400", pct: totalTasksCount > 0 ? Math.round((statusMap.BLOCKED / totalTasksCount) * 100) : 0 },
    { label: "Done", count: statusMap.DONE, color: "bg-emerald-600", dotColor: "bg-emerald-400", pct: totalTasksCount > 0 ? Math.round((statusMap.DONE / totalTasksCount) * 100) : 0 },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* 1. Left: Tasks by Priority & Pipeline (7 cols) */}
      <div className="lg:col-span-7 border border-white/[0.08] bg-[#0c0c12]/80 p-5 sm:p-6 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-white/[0.06] mb-5">
            <div>
              <h2 className="text-base font-semibold text-zinc-100">Tasks by Priority</h2>
              <p className="text-xs text-zinc-400 mt-0.5">Distribution of active project tasks across urgency levels</p>
            </div>
            <span className="text-xs font-mono uppercase text-zinc-400 bg-zinc-900 border border-zinc-800 px-2.5 py-1">
              {totalTasksCount} tasks
            </span>
          </div>

          <PriorityChart data={chartData} />

          {/* Pipeline Stage Bar */}
          <div className="mt-6 pt-5 border-t border-white/[0.06]">
            <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-300">Pipeline Status</span>
              <span className="font-mono text-[11px] text-zinc-500">{statusMap.DONE} of {totalTasksCount} completed</span>
            </div>

            <div className="w-full h-1.5 bg-zinc-900 overflow-hidden flex mb-4">
              {pipelineStages.map((st, i) => (
                <div
                  key={i}
                  style={{ width: `${st.pct}%` }}
                  className={`${st.color} h-full transition-all`}
                  title={`${st.label}: ${st.count} (${st.pct}%)`}
                />
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {pipelineStages.map((st, i) => (
                <div
                  key={i}
                  className="border border-white/[0.05] bg-zinc-900/40 p-2.5 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span className={`w-1.5 h-1.5 ${st.dotColor}`} />
                    <span className="text-xs text-zinc-400">{st.label}</span>
                  </div>
                  <span className="text-xs font-mono font-semibold text-zinc-200 tabular-nums">
                    {st.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-4 mt-5 border-t border-white/[0.06] flex items-center justify-between text-xs">
          <Link
            href={`/org/${orgSlug}/tasks`}
            className="text-zinc-400 hover:text-white transition-colors flex items-center gap-1 group font-mono text-[11px] uppercase tracking-wider"
          >
            <span>Open tasks board</span>
            <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
          </Link>
          <span className="text-zinc-600 font-mono text-[10px] uppercase">Realtime State</span>
        </div>
      </div>

      {/* 2. Right: Workflow Performance (5 cols) */}
      <div className="lg:col-span-5 border border-white/[0.08] bg-[#0c0c12]/80 p-5 sm:p-6 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-white/[0.06] mb-5">
            <div>
              <h2 className="text-base font-semibold text-zinc-100">Workflow Engine</h2>
              <p className="text-xs text-zinc-400 mt-0.5">Automated DAG orchestrations and dispatch history</p>
            </div>
            <span className="text-[10px] font-mono tracking-wider uppercase text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5">
              Active
            </span>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="border border-white/[0.06] bg-zinc-900/50 p-3.5">
                <div className="text-[11px] font-mono uppercase text-zinc-500">Active Workflows</div>
                <div className="text-2xl font-semibold text-zinc-100 mt-1 tabular-nums font-mono">
                  {activeWorkflowsCount}
                </div>
              </div>

              <div className="border border-white/[0.06] bg-zinc-900/50 p-3.5">
                <div className="text-[11px] font-mono uppercase text-zinc-500">Total Executions</div>
                <div className="text-2xl font-semibold text-zinc-100 mt-1 tabular-nums font-mono">
                  {totalRunsCount}
                </div>
              </div>
            </div>

            {/* Run outcomes list */}
            <div className="border border-white/[0.06] bg-zinc-900/30 p-3.5 space-y-2.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">Execution Status Mix</div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex items-center justify-between p-2.5 bg-emerald-500/5 border border-emerald-500/15 text-emerald-300">
                  <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase">
                    <span className="w-1.5 h-1.5 bg-emerald-400" />
                    Successful
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums">{completedRuns}</span>
                </div>

                <div className="flex items-center justify-between p-2.5 bg-blue-500/5 border border-blue-500/15 text-blue-300">
                  <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase">
                    <span className="w-1.5 h-1.5 bg-blue-400" />
                    In Flight
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums">{runningRuns}</span>
                </div>

                <div className="flex items-center justify-between p-2.5 bg-rose-500/5 border border-rose-500/15 text-rose-300">
                  <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase">
                    <span className="w-1.5 h-1.5 bg-rose-400" />
                    Failed
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums">{failedRuns}</span>
                </div>

                <div className="flex items-center justify-between p-2.5 bg-purple-500/5 border border-purple-500/15 text-purple-300">
                  <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase">
                    <span className="w-1.5 h-1.5 bg-purple-400" />
                    Compensated
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums">{rollbackRuns}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 mt-5 border-t border-white/[0.06] flex items-center justify-between text-xs">
          <Link
            href={`/org/${orgSlug}/workflows/new`}
            className="text-zinc-200 hover:text-white font-mono text-[11px] uppercase tracking-wider flex items-center gap-1 group"
          >
            <span>Create new workflow</span>
            <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
          </Link>
          <Link
            href={`/org/${orgSlug}/runs`}
            className="text-zinc-500 hover:text-zinc-300 font-mono text-[11px] uppercase transition-colors"
          >
            Execution logs →
          </Link>
        </div>
      </div>
    </div>
  );
}
