"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Workflow,
  Plus,
  ArrowRight,
  Trash2,
  Check,
  CheckSquare,
  Square,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { ModalPortal } from "../ui/ModalPortal";
import {
  deleteWorkflowAction,
  deleteMultipleWorkflowsAction,
} from "@/app/actions/workflows/workflow";
import { toast } from "sonner";
import { clsx } from "clsx";

export interface WorkflowListItem {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  publishedVersion: {
    versionNumber: number;
  } | null;
  createdAt: Date | string;
}

interface WorkflowsDashboardClientProps {
  orgSlug: string;
  orgName: string;
  initialWorkflows: WorkflowListItem[];
}

export function WorkflowsDashboardClient({
  orgSlug,
  orgName,
  initialWorkflows,
}: WorkflowsDashboardClientProps) {
  const router = useRouter();
  const [workflows, setWorkflows] = useState<WorkflowListItem[]>(initialWorkflows);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [singleDeleteWf, setSingleDeleteWf] = useState<WorkflowListItem | null>(null);
  const [isSingleDeleting, setIsSingleDeleting] = useState(false);

  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  // Sync if initialWorkflows changes from server
  React.useEffect(() => {
    setWorkflows(initialWorkflows);
  }, [initialWorkflows]);

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const isAllSelected =
    workflows.length > 0 && workflows.every((w) => selectedIds.has(w.id));

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(workflows.map((w) => w.id)));
    }
  };

  const handleSingleDelete = async () => {
    if (!singleDeleteWf || isSingleDeleting) return;
    const target = singleDeleteWf;
    setIsSingleDeleting(true);

    try {
      const res = await deleteWorkflowAction(orgSlug, target.id);
      if (res.success) {
        setWorkflows((prev) => prev.filter((w) => w.id !== target.id));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(target.id);
          return next;
        });
        toast.success(`Workflow "${target.name}" deleted.`);
        setSingleDeleteWf(null);
        router.refresh();
      } else {
        toast.error(res.error || "Failed to delete workflow.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete workflow.");
    } finally {
      setIsSingleDeleting(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0 || isBulkDeleting) return;
    const targetIds = Array.from(selectedIds);
    setIsBulkDeleting(true);

    try {
      const res = await deleteMultipleWorkflowsAction(orgSlug, targetIds);
      if (res.success) {
        const deletedSet = new Set(res.deletedIds || targetIds);
        setWorkflows((prev) => prev.filter((w) => !deletedSet.has(w.id)));
        setSelectedIds(new Set());
        setShowBulkDeleteModal(false);
        toast.success(
          res.deletedCount === 1
            ? "1 workflow deleted successfully."
            : `${res.deletedCount} workflows deleted successfully.`
        );
        router.refresh();
      } else {
        toast.error(res.error || "Failed to delete selected workflows.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete workflows.");
    } finally {
      setIsBulkDeleting(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Automations & Workflows
            </h1>
            <span className="text-xs font-medium text-zinc-400 bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded-md">
              {workflows.length} {workflows.length === 1 ? "workflow" : "workflows"}
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Construct, simulate, and manage event-driven DAG workflows for{" "}
            <span className="text-zinc-200 font-medium">{orgName}</span>.
          </p>
        </div>

        <Link
          href={`/org/${orgSlug}/workflows/new`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-mono text-xs font-semibold px-4 py-2 transition-all shadow-[0_0_20px_rgba(255,255,255,0.12)] active:scale-[0.98] shrink-0"
        >
          <Plus size={14} />
          <span>New Workflow</span>
        </Link>
      </div>

      {/* Bulk Action Toolbar */}
      {selectedIds.size > 0 && (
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
              {selectedIds.size} {selectedIds.size === 1 ? "workflow" : "workflows"} selected
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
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
              <span>Delete Selected ({selectedIds.size})</span>
            </button>
          </div>
        </div>
      )}

      {/* Grid of DAGs */}
      {workflows.length === 0 ? (
        <EmptyState
          icon={Workflow}
          title="No workflows created yet"
          description="Construct visual orchestrations with triggers, action blades, and transactional sagas."
          action={{
            label: "Create First Workflow",
            href: `/org/${orgSlug}/workflows/new`,
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {workflows.map((wf) => {
            const isSelected = selectedIds.has(wf.id);

            return (
              <div
                key={wf.id}
                onClick={() => router.push(`/org/${orgSlug}/workflows/${wf.id}`)}
                className={clsx(
                  "group relative rounded-xl border p-5 transition-all flex flex-col justify-between shadow-sm cursor-pointer",
                  isSelected
                    ? "border-blue-500/60 bg-blue-950/15 shadow-[0_0_20px_rgba(59,130,246,0.15)]"
                    : "border-white/[0.08] bg-[#0c0c12]/80 hover:border-white/[0.18] hover:bg-[#111118]"
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2.5">
                      {/* Checkbox */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleSelect(wf.id);
                        }}
                        className={clsx(
                          "w-4 h-4 rounded border transition-colors flex items-center justify-center shrink-0 cursor-pointer",
                          isSelected
                            ? "bg-blue-600 border-blue-500 text-white"
                            : "border-zinc-700 bg-zinc-900 hover:border-zinc-500 text-transparent"
                        )}
                        aria-label={isSelected ? "Deselect workflow" : "Select workflow"}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </button>

                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 group-hover:text-zinc-200 transition-colors">
                        <Workflow size={15} />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                          wf.publishedVersion
                            ? wf.isActive
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                              : "bg-zinc-800 text-zinc-400 border-zinc-700"
                            : "bg-zinc-800 text-zinc-400 border-zinc-700/60"
                        }`}
                      >
                        {wf.publishedVersion
                          ? `v${wf.publishedVersion.versionNumber} · ${
                              wf.isActive ? "Active" : "Paused"
                            }`
                          : "Draft"}
                      </span>

                      {/* Delete Action Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSingleDeleteWf(wf);
                        }}
                        className="text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors p-1 rounded-md cursor-pointer"
                        title="Delete Workflow"
                        aria-label="Delete workflow"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <h2 className="text-sm font-semibold text-zinc-100 group-hover:text-white transition-colors truncate">
                    {wf.name}
                  </h2>

                  <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed mt-1.5 mb-4">
                    {wf.description || "No description provided."}
                  </p>
                </div>

                <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-500">
                  <span>ID: {wf.id.slice(0, 10)}</span>
                  <span className="text-zinc-400 group-hover:text-white flex items-center gap-1 font-medium transition-colors">
                    <span>Open canvas</span>
                    <ArrowRight size={12} />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Single Delete Confirmation Modal */}
      {singleDeleteWf && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
              onClick={() => !isSingleDeleting && setSingleDeleteWf(null)}
            />
            <div className="relative z-10 w-full max-w-md rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl p-6 overflow-hidden">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-zinc-100">
                    Delete Workflow
                  </h3>
                  <p className="text-xs text-zinc-400">
                    This action is permanent and cannot be undone.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-zinc-900/60 border border-zinc-800/80 mb-5">
                <p className="text-xs font-semibold text-zinc-200">
                  {singleDeleteWf.name}
                </p>
                {singleDeleteWf.description && (
                  <p className="text-[11px] text-zinc-400 line-clamp-2 mt-1">
                    {singleDeleteWf.description}
                  </p>
                )}
                <div className="mt-2 text-[10px] text-zinc-500 font-mono">
                  ID: {singleDeleteWf.id}
                </div>
              </div>

              <p className="text-xs text-zinc-400 mb-5">
                Deleting this workflow will also remove all its published versions, trigger dispatches, and execution run history.
              </p>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSingleDeleteWf(null)}
                  disabled={isSingleDeleting}
                  className="px-3.5 py-1.5 rounded-lg border border-zinc-800 text-xs font-medium text-zinc-300 hover:bg-zinc-900 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSingleDelete}
                  disabled={isSingleDeleting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-lg shadow-rose-950/50 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSingleDeleting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Workflow</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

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
                    Delete Multiple Workflows
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Permanently delete {selectedIds.size} selected workflows and all their versions.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-zinc-900/60 border border-zinc-800/80 mb-5">
                <p className="text-xs text-zinc-300">
                  Are you sure you want to proceed? All corresponding DAG definitions, execution runs, and trigger dispatches will be erased.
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
                  onClick={handleBulkDelete}
                  disabled={isBulkDeleting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-lg shadow-rose-950/50 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isBulkDeleting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting {selectedIds.size}...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete {selectedIds.size} Workflows</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
