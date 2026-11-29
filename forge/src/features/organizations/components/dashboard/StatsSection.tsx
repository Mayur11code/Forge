// src/features/organizations/components/dashboard/StatsSection.tsx
import React from "react";
import Link from "next/link";
import { db } from "@/lib/prisma/db";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { notFound } from "next/navigation";
import { ArrowRight, ArrowUpRight } from "lucide-react";

export default async function StatsSection({
  orgSlug,
}: {
  orgSlug: string;
}) {
  const access = await getOrgAccess(orgSlug);
  if (!access) notFound();

  const orgId = access.organization.id;
  const userId = access.userId;

  const [
    totalProjects,
    totalWorkflows,
    activeWorkflows,
    totalRuns,
    completedRuns,
    runningRuns,
    failedRuns,
    totalTasks,
    completedTasks,
    inProgressTasks,
    blockedTasks,
    assignedToMe,
    totalMembers,
  ] = await Promise.all([
    db.project.count({ where: { orgId } }),
    db.workflow.count({ where: { orgId } }),
    db.workflow.count({ where: { orgId, isActive: true } }),
    db.workflowRun.count({ where: { workflow: { orgId } } }),
    db.workflowRun.count({ where: { workflow: { orgId }, status: "COMPLETED" } }),
    db.workflowRun.count({ where: { workflow: { orgId }, status: "RUNNING" } }),
    db.workflowRun.count({
      where: {
        workflow: { orgId },
        status: { in: ["FAILED", "REQUIRES_INTERVENTION"] },
      },
    }),
    db.task.count({ where: { project: { orgId } } }),
    db.task.count({ where: { status: "DONE", project: { orgId } } }),
    db.task.count({ where: { status: "IN_PROGRESS", project: { orgId } } }),
    db.task.count({ where: { status: "BLOCKED", project: { orgId } } }),
    db.task.count({ where: { assigneeId: userId, project: { orgId } } }),
    db.membership.count({ where: { orgId } }),
  ]);

  const workflowSuccessRate =
    totalRuns > 0 ? Math.round((completedRuns / totalRuns) * 100) : 100;

  const taskCompletionRate =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* 1. Featured Architectural Anchor Card (5 cols) */}
      <Link
        href={`/org/${orgSlug}/workflows`}
        className="lg:col-span-5 border border-white/[0.09] bg-gradient-to-b from-[#0e0e16] to-[#07070b] p-6 hover:border-white/[0.22] transition-all duration-300 shadow-[0_8px_30px_rgba(0,0,0,0.6)] flex flex-col justify-between group relative overflow-hidden"
      >
        <div>
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2 px-2.5 py-1 border border-white/[0.08] bg-white/[0.03] text-xs font-mono text-zinc-300">
              <span className="w-1.5 h-1.5 bg-emerald-400 animate-pulse" />
              <span>DAG Orchestration Engine</span>
            </div>
            <span className="text-xs text-zinc-500 font-mono">
              {activeWorkflows} active / {totalWorkflows} total
            </span>
          </div>

          <div className="space-y-1 mb-6">
            <div className="text-[10px] uppercase tracking-widest text-zinc-500 font-mono">
              Registered Automations
            </div>
            <div className="text-5xl font-light tracking-tight text-white tabular-nums">
              {totalWorkflows}
              <span className="text-sm font-normal text-zinc-500 ml-2">DAGs</span>
            </div>
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed mb-6">
            Event-driven visual orchestrations with transactional outbox event sources and atomic reverse saga rollbacks.
          </p>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-3 border border-white/[0.06] bg-black/40">
              <div className="text-[10px] text-zinc-500 font-mono uppercase tracking-wider">Active Engine</div>
              <div className="text-sm font-semibold text-zinc-200 mt-0.5">{activeWorkflows} Online</div>
            </div>
            <div className="p-3 border border-white/[0.06] bg-black/40">
              <div className="text-[10px] text-zinc-500 font-mono uppercase tracking-wider">Draft Versions</div>
              <div className="text-sm font-semibold text-zinc-200 mt-0.5">{totalWorkflows - activeWorkflows} Pending</div>
            </div>
          </div>
        </div>

        <div className="pt-5 mt-6 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-400 group-hover:text-white transition-colors">
          <span className="font-mono text-[11px] tracking-wide uppercase">Open visual canvas editor</span>
          <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
        </div>
      </Link>

      {/* 2. Secondary Cluster (7 cols, 3 cards) */}
      <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-5">
        {/* Card A: Total Executions */}
        <Link
          href={`/org/${orgSlug}/runs`}
          className="border border-white/[0.08] bg-[#09090e] p-5 hover:border-white/[0.18] hover:bg-[#0d0d14] transition-all flex flex-col justify-between group shadow-sm"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-[10px] font-mono tracking-wider text-zinc-500 uppercase">
                {"// 01 EXEC"}
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5">
                {workflowSuccessRate}% ok
              </span>
            </div>

            <div className="text-xs text-zinc-400 font-medium">Executions</div>
            <div className="text-3xl font-semibold tracking-tight text-white tabular-nums my-1.5">
              {totalRuns}
            </div>
            <p className="text-xs text-zinc-500 line-clamp-2 mt-2 leading-relaxed">
              {completedRuns} completed · {failedRuns} failed · {runningRuns} in flight
            </p>
          </div>

          <div className="pt-4 mt-4 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-400 group-hover:text-zinc-200">
            <span className="font-mono text-[11px] tracking-wide uppercase">Inspect runs</span>
            <ArrowUpRight size={13} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
        </Link>

        {/* Card B: Task Pipeline */}
        <Link
          href={`/org/${orgSlug}/tasks`}
          className="border border-white/[0.08] bg-[#09090e] p-5 hover:border-white/[0.18] hover:bg-[#0d0d14] transition-all flex flex-col justify-between group shadow-sm"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-[10px] font-mono tracking-wider text-zinc-500 uppercase">
                {"// 02 TASKS"}
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-300 bg-zinc-800/80 border border-zinc-700 px-2 py-0.5">
                {taskCompletionRate}% done
              </span>
            </div>

            <div className="text-xs text-zinc-400 font-medium">Task Pipeline</div>
            <div className="text-3xl font-semibold tracking-tight text-white tabular-nums my-1.5">
              {totalTasks}
            </div>
            <p className="text-xs text-zinc-500 line-clamp-2 mt-2 leading-relaxed">
              {inProgressTasks} active · {blockedTasks} blocked
            </p>
          </div>

          <div className="pt-4 mt-4 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-400 group-hover:text-zinc-200">
            <span className="font-mono text-[11px] tracking-wide uppercase">Tasks board</span>
            <ArrowUpRight size={13} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
        </Link>

        {/* Card C: Operator Queue */}
        <Link
          href={`/org/${orgSlug}/tasks?assignee=${userId}`}
          className="border border-white/[0.08] bg-[#09090e] p-5 hover:border-white/[0.18] hover:bg-[#0d0d14] transition-all flex flex-col justify-between group shadow-sm"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-[10px] font-mono tracking-wider text-zinc-500 uppercase">
                {"// 03 QUEUE"}
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 bg-zinc-800/80 border border-zinc-700 px-2 py-0.5">
                {totalMembers} seats
              </span>
            </div>

            <div className="text-xs text-zinc-400 font-medium">Your Queue</div>
            <div className="text-3xl font-semibold tracking-tight text-white tabular-nums my-1.5">
              {assignedToMe}
            </div>
            <p className="text-xs text-zinc-500 line-clamp-2 mt-2 leading-relaxed">
              Across {totalProjects} active {totalProjects === 1 ? "project" : "projects"}
            </p>
          </div>

          <div className="pt-4 mt-4 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-400 group-hover:text-zinc-200">
            <span className="font-mono text-[11px] tracking-wide uppercase">Open queue</span>
            <ArrowUpRight size={13} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
        </Link>
      </div>
    </div>
  );
}
