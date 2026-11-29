"use client";

import React, { startTransition, useOptimistic } from "react";
import { Task, TaskStatus } from "@prisma/client";
import CreateTaskForm from "./CreateTaskForm";
import TaskCard from "@/features/organizations/components/TaskCard";
import TaskFilters, { TaskFilterMember } from "@/features/tasks/components/TaskFilters";
import { createTask } from "@/app/actions/Tasks/createTask";
import { Layers } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

type ProjectModeProps = {
  mode: "project";
  param: { orgId: string };
  projectId: string;
  initialtasks: Task[];
  totalCount?: number;
  currentPage?: number;
  totalPages?: number;
  pageSize?: number;
  members?: TaskFilterMember[];
};

type OrgModeProps = {
  mode: "org";
  param: { orgId: string };
  initialtasks: Task[];
  totalCount?: number;
  currentPage?: number;
  totalPages?: number;
  pageSize?: number;
  members?: TaskFilterMember[];
};

type TaskBoxProps = ProjectModeProps | OrgModeProps;

export default function TaskBox(props: TaskBoxProps) {
  const isProjectMode = props.mode === "project";

  const totalCount = props.totalCount ?? props.initialtasks.length;
  const currentPage = props.currentPage ?? 1;
  const pageSize = props.pageSize ?? 12;
  const totalPages = props.totalPages ?? Math.max(1, Math.ceil(totalCount / pageSize));

  const [optimisticTasks, updateOptimisticTasks] = useOptimistic(
    props.initialtasks,
    (
      state: Task[],
      action:
        | { type: "add"; task: Task }
        | { type: "replace"; task: Task; tempId: string }
        | { type: "status"; taskId: string; newStatus: TaskStatus }
    ) => {
      if (action.type === "add") return [action.task, ...state];
      if (action.type === "replace") {
        return state.map((t) => (t.id === action.tempId ? action.task : t));
      }
      if (action.type === "status") {
        return state.map((t) =>
          t.id === action.taskId ? { ...t, status: action.newStatus } : t
        );
      }
      return state;
    }
  );

  async function handleAddTask(
    input: string | { title: string; description?: string; priority?: TaskStatus | "LOW" | "MEDIUM" | "HIGH"; assigneeId?: string | null }
  ) {
    if (!isProjectMode) return { success: false, error: "Not in project mode" };

    const title = typeof input === "string" ? input : input.title;
    const description = typeof input === "string" ? "No description provided." : (input.description || "No description provided.");
    const priority = typeof input === "string" ? "MEDIUM" : ((input.priority as "LOW" | "MEDIUM" | "HIGH") || "MEDIUM");
    const assigneeId = typeof input === "string" ? null : (input.assigneeId || null);

    const tempId = "temp-" + Date.now();
    const tempTask: Task = {
      id: tempId,
      title,
      status: "TODO",
      priority,
      projectId: props.projectId,
      assigneeId,
      createdAt: new Date(),
      updatedAt: new Date(),
      completedAt: null,
      description,
      originType: "USER",
      originWorkflowId: null,
      originWorkflowVersionId: null,
      originWorkflowRunId: null,
    };

    startTransition(() => {
      updateOptimisticTasks({ type: "add", task: tempTask });
    });

    try {
      const result = await createTask({
        title,
        description: description === "No description provided." ? undefined : description,
        priority,
        assigneeId: assigneeId || undefined,
        projectId: props.projectId,
      });

      if (result.success && result.task) {
        startTransition(() => {
          updateOptimisticTasks({
            type: "replace",
            task: result.task!,
            tempId,
          });
        });
        return result;
      } else {
        console.warn("Task creation failed:", result.error);
        return result;
      }
    } catch (e) {
      console.error(e);
      return { success: false, error: "An unexpected error occurred" };
    }
  }

  const handleTaskStatusChange = (taskId: string, newStatus: TaskStatus) => {
    startTransition(() => {
      updateOptimisticTasks({ type: "status", taskId, newStatus });
    });
  };

  return (
    <section className="animate-in fade-in duration-300">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Main Task Management Container */}
        <div className="rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-6 shadow-2xl backdrop-blur-xl space-y-6">
          {/* Task Creation (in project mode) */}
          {isProjectMode && (
            <div className="pb-4 border-b border-white/[0.06]">
              <CreateTaskForm onCreate={handleAddTask} members={props.members} />
            </div>
          )}

          {/* Filtering, Search & Pagination Controls */}
          <TaskFilters
            totalCount={totalCount}
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            members={props.members}
          />

          {/* Task Grid */}
          {optimisticTasks.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No tasks found"
              description="Try adjusting your search query, priority, or status filters, or create a new task above."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pt-2">
              {optimisticTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  orgSlug={props.param.orgId}
                  onStatusChange={handleTaskStatusChange}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
