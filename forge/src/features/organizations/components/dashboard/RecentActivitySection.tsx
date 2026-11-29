// src/features/organizations/components/dashboard/RecentActivitySection.tsx
import React from "react";
import Link from "next/link";
import { db } from "@/lib/prisma/db";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";

function getRunBadge(status: string) {
  switch (status) {
    case "RUNNING":
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-blue-500/10 text-blue-400 border border-blue-500/20">
          <span className="w-1.5 h-1.5 bg-blue-400 animate-pulse" />
          In Flight
        </span>
      );
    case "COMPLETED":
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <span className="w-1.5 h-1.5 bg-emerald-400" />
          Completed
        </span>
      );
    case "FAILED":
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-rose-500/10 text-rose-400 border border-rose-500/20">
          <span className="w-1.5 h-1.5 bg-rose-400" />
          Failed
        </span>
      );
    case "ROLLING_BACK":
    case "ROLLED_BACK":
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-purple-500/10 text-purple-400 border border-purple-500/20">
          <span className="w-1.5 h-1.5 bg-purple-400" />
          Compensated
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-zinc-900 text-zinc-400 border border-zinc-800">
          <span className="w-1.5 h-1.5 bg-zinc-500" />
          Pending
        </span>
      );
  }
}

function getTaskStatusBadge(status: string) {
  switch (status) {
    case "DONE":
      return (
        <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          Done
        </span>
      );
    case "IN_PROGRESS":
      return (
        <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-blue-500/10 text-blue-400 border border-blue-500/20">
          In Progress
        </span>
      );
    case "BLOCKED":
      return (
        <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-rose-500/10 text-rose-400 border border-rose-500/20">
          Blocked
        </span>
      );
    default:
      return (
        <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-zinc-900 text-zinc-400 border border-zinc-800">
          Todo
        </span>
      );
  }
}

function getPriorityBadge(priority: string) {
  switch (priority) {
    case "HIGH":
      return (
        <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wider bg-rose-500/10 text-rose-400 border border-rose-500/20">
          High
        </span>
      );
    case "MEDIUM":
      return (
        <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/20">
          Medium
        </span>
      );
    default:
      return (
        <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wider bg-zinc-900 text-zinc-400 border border-zinc-800">
          Low
        </span>
      );
  }
}

function formatRelativeTime(date: Date) {
  const diffMs = Date.now() - new Date(date).getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export default async function RecentActivitySection({
  orgSlug,
}: {
  orgSlug: string;
}) {
  const access = await getOrgAccess(orgSlug);
  if (!access) notFound();

  const orgId = access.organization.id;

  const [recentRuns, recentTasks] = await Promise.all([
    db.workflowRun.findMany({
      where: {
        workflow: { orgId },
      },
      orderBy: { startedAt: "desc" },
      take: 5,
      include: {
        workflow: {
          select: {
            id: true,
            name: true,
          },
        },
        stepRuns: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    }),
    db.task.findMany({
      where: {
        project: { orgId },
      },
      orderBy: { updatedAt: "desc" },
      take: 5,
      include: {
        project: {
          select: {
            id: true,
            name: true,
          },
        },
        assignee: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    }),
  ]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* 1. Workflow Dispatches */}
      <div className="border border-white/[0.08] bg-[#0c0c12]/80 p-5 sm:p-6 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-white/[0.06] mb-4">
            <div>
              <h2 className="text-base font-semibold text-zinc-100">Recent Workflow Executions</h2>
              <p className="text-xs text-zinc-400 mt-0.5">Live dispatches and step status updates</p>
            </div>
            <Link
              href={`/org/${orgSlug}/runs`}
              className="text-xs text-zinc-400 hover:text-white transition-colors flex items-center gap-1 font-mono uppercase tracking-wider"
            >
              <span>View all</span>
              <ArrowRight size={12} />
            </Link>
          </div>

          <div className="divide-y divide-white/[0.04]">
            {recentRuns.length > 0 ? (
              recentRuns.map((run) => {
                const duration =
                  run.completedAt && run.startedAt
                    ? run.completedAt.getTime() - run.startedAt.getTime()
                    : null;

                return (
                  <Link
                    key={run.id}
                    href={`/org/${orgSlug}/workflows/${run.workflowId}`}
                    className="group py-3 px-2 -mx-2 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-7 w-7 border border-white/[0.08] bg-zinc-950 flex items-center justify-center shrink-0 font-mono text-[9px] text-zinc-400 group-hover:text-zinc-200 group-hover:border-white/20 transition-colors">
                        DAG
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-200 group-hover:text-white truncate">
                          {run.workflow.name}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-500 mt-0.5">
                          <span>{run.stepRuns.length} steps</span>
                          {duration !== null && (
                            <>
                              <span>·</span>
                              <span>{duration < 1000 ? `${duration}ms` : `${(duration / 1000).toFixed(1)}s`}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {getRunBadge(run.status)}
                      <span className="text-[11px] font-mono text-zinc-500 hidden sm:inline">
                        {formatRelativeTime(run.startedAt)}
                      </span>
                    </div>
                  </Link>
                );
              })
            ) : (
              <div className="py-8 text-center text-xs font-mono text-zinc-500">
                No executions recorded yet.
              </div>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-500">
          <span className="font-mono text-[10px] uppercase">Transactional Event Stream</span>
          <Link
            href={`/org/${orgSlug}/runs`}
            className="text-zinc-400 hover:text-zinc-200 font-mono text-[11px] uppercase"
          >
            All execution logs →
          </Link>
        </div>
      </div>

      {/* 2. Task Mutations */}
      <div className="border border-white/[0.08] bg-[#0c0c12]/80 p-5 sm:p-6 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-white/[0.06] mb-4">
            <div>
              <h2 className="text-base font-semibold text-zinc-100">Recent Task Activity</h2>
              <p className="text-xs text-zinc-400 mt-0.5">Latest project task updates and ownership</p>
            </div>
            <Link
              href={`/org/${orgSlug}/tasks`}
              className="text-xs text-zinc-400 hover:text-white transition-colors flex items-center gap-1 font-mono uppercase tracking-wider"
            >
              <span>View all</span>
              <ArrowRight size={12} />
            </Link>
          </div>

          <div className="divide-y divide-white/[0.04]">
            {recentTasks.length > 0 ? (
              recentTasks.map((task) => (
                <Link
                  key={task.id}
                  href={`/org/${orgSlug}/tasks`}
                  className="group py-3 px-2 -mx-2 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-7 w-7 border border-white/[0.08] bg-zinc-950 flex items-center justify-center shrink-0 font-mono text-[9px] text-zinc-400 group-hover:text-zinc-200 group-hover:border-white/20 transition-colors">
                      TSK
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-200 group-hover:text-white truncate">
                        {task.title}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-500 mt-0.5">
                        <span className="truncate max-w-[120px]">{task.project.name}</span>
                        <span>·</span>
                        <span>{task.assignee?.name || "Unassigned"}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {getPriorityBadge(task.priority)}
                    {getTaskStatusBadge(task.status)}
                  </div>
                </Link>
              ))
            ) : (
              <div className="py-8 text-center text-xs font-mono text-zinc-500">
                No task activity recorded yet.
              </div>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-500">
          <span className="font-mono text-[10px] uppercase">Tenant Isolation Active</span>
          <Link
            href={`/org/${orgSlug}/tasks`}
            className="text-zinc-400 hover:text-zinc-200 font-mono text-[11px] uppercase"
          >
            All tasks matrix →
          </Link>
        </div>
      </div>
    </div>
  );
}
