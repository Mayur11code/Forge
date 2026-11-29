"use client";

import React, { startTransition, useOptimistic, useState } from "react";
import { Task, TaskStatus } from "@prisma/client";
import CreateTaskForm from "./CreateTaskForm";
import TaskCard from "@/features/organizations/components/TaskCard";
import TaskFilters, { TaskFilterMember } from "@/features/tasks/components/TaskFilters";
import { createTask } from "@/app/actions/Tasks/createTask";
import { deleteTaskAction, deleteMultipleTasksAction } from "@/app/actions/Tasks/deleteTask";
import { Layers, Trash2, CheckSquare, Square, AlertTriangle, Loader2, X } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { ModalPortal } from "./ui/ModalPortal";
import { toast } from "sonner";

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

  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);

  const [optimisticTasks, updateOptimisticTasks] = useOptimistic(
    props.initialtasks,
    (
      state: Task[],
      action:
        | { type: "add"; task: Task }
        | { type: "replace"; task: Task; tempId: string }
        | { type: "status"; taskId: string; newStatus: TaskStatus }
        | { type: "remove"; taskId: string }
        | { type: "remove_multiple"; taskIds: string[] }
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
      if (action.type === "remove") {
        return state.filter((t) => t.id !== action.taskId);
      }
      if (action.type === "remove_multiple") {
        const idSet = new Set(action.taskIds);
        return state.filter((t) => !idSet.has(t.id));
      }
      return state;
    }
  );

  const handleToggleSelect = (taskId: string) => {
    setSelectedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) {
        next.delete(taskId);
      } else {
        next.add(taskId);
      }
      return next;
    });
  };

  const isAllSelected =
    optimisticTasks.length > 0 &&
    optimisticTasks.every((task) => selectedTaskIds.has(task.id));

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedTaskIds(new Set());
    } else {
      setSelectedTaskIds(new Set(optimisticTasks.map((t) => t.id)));
    }
  };

  const handleSingleDelete = async (taskId: string) => {
    startTransition(() => {
      updateOptimisticTasks({ type: "remove", taskId });
    });
    setSelectedTaskIds((prev) => {
      const next = new Set(prev);
      next.delete(taskId);
      return next;
    });

    const res = await deleteTaskAction({
      orgSlug: props.param.orgId,
      taskId,
    });

    if (!res.success) {
      toast.error(res.error || "Failed to delete task.");
      throw new Error(res.error || "Failed to delete task.");
    } else {
      toast.success("Task deleted successfully.");
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (selectedTaskIds.size === 0 || isBulkDeleting) return;
    const targetIds = Array.from(selectedTaskIds);
    setIsBulkDeleting(true);

    startTransition(() => {
      updateOptimisticTasks({ type: "remove_multiple", taskIds: targetIds });
    });

    try {
      const res = await deleteMultipleTasksAction({
        orgSlug: props.param.orgId,
        taskIds: targetIds,
      });

      if (res.success) {
        toast.success(
          res.deletedCount === 1
            ? "1 task deleted successfully."
            : `${res.deletedCount} tasks deleted successfully.`
        );
        setSelectedTaskIds(new Set());
        setShowBulkDeleteModal(false);
      } else {
        toast.error(res.error || "Failed to delete selected tasks.");
      }
    } catch (err) {
      toast.error("An unexpected error occurred while deleting tasks.");
    } finally {
      setIsBulkDeleting(false);
    }
  };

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
    <section className="animate-in fade-in duration-300 relative">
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

          {/* Bulk Selection Header Bar (if any selected) */}
          {selectedTaskIds.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-blue-950/30 border border-blue-500/30 text-blue-200 animate-in fade-in duration-200">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
                >
                  {isAllSelected ? (
                    <CheckSquare className="w-4 h-4 text-blue-400" />
                  ) : (
                    <Square className="w-4 h-4 text-zinc-400" />
                  )}
                  <span>{isAllSelected ? "Deselect All" : "Select All Visible"}</span>
                </button>
                <span className="text-zinc-600">•</span>
                <span className="text-xs font-semibold text-blue-300 font-mono">
                  {selectedTaskIds.size} {selectedTaskIds.size === 1 ? "task" : "tasks"} selected
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTaskIds(new Set())}
                  className="px-2.5 py-1 text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => setShowBulkDeleteModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-md shadow-rose-950/40 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected ({selectedTaskIds.size})</span>
                </button>
              </div>
            </div>
          )}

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
                  selectable={true}
                  isSelected={selectedTaskIds.has(task.id)}
                  onToggleSelect={handleToggleSelect}
                  onDelete={handleSingleDelete}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bulk Delete Confirmation Modal */}
      {showBulkDeleteModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
              onClick={() => !isBulkDeleting && setShowBulkDeleteModal(false)}
            />
            <div className="relative z-10 w-full max-w-md rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl p-6 overflow-hidden">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-zinc-100">
                    Delete Multiple Tasks
                  </h3>
                  <p className="text-xs text-zinc-400">
                    This will permanently remove {selectedTaskIds.size} selected tasks and their associated attachments.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-zinc-900/60 border border-zinc-800/80 mb-5">
                <p className="text-xs text-zinc-300">
                  Are you sure you want to proceed? This operation cannot be rolled back.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowBulkDeleteModal(false)}
                  disabled={isBulkDeleting}
                  className="px-3.5 py-1.5 rounded-lg border border-zinc-800 text-xs font-medium text-zinc-300 hover:bg-zinc-900 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleBulkDeleteConfirm}
                  disabled={isBulkDeleting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-lg shadow-rose-950/50 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isBulkDeleting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting {selectedTaskIds.size}...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete {selectedTaskIds.size} Tasks</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </section>
  );
}
