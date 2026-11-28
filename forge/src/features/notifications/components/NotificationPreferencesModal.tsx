// src/features/notifications/components/NotificationPreferencesModal.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  getNotificationPreferencesAction,
  updateNotificationPreferencesAction,
} from "@/app/actions/notifications";
import { Settings2, Check, Mail, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface NotificationPreferencesModalProps {
  orgId: string;
  isOpen: boolean;
  onClose: () => void;
}

export function NotificationPreferencesModal({
  orgId,
  isOpen,
  onClose,
}: NotificationPreferencesModalProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [taskAssigned, setTaskAssigned] = useState(true);
  const [workflowSuccess, setWorkflowSuccess] = useState(true);
  const [workflowFailed, setWorkflowFailed] = useState(true);

  useEffect(() => {
    if (!isOpen) return;

    let mounted = true;
    setLoading(true);
    getNotificationPreferencesAction({ orgId })
      .then((pref) => {
        if (!mounted) return;
        setTaskAssigned(pref.taskAssigned);
        setWorkflowSuccess(pref.workflowSuccess);
        setWorkflowFailed(pref.workflowFailed);
      })
      .catch((err) => {
        console.error("[LOAD_NOTIFICATION_PREF_ERROR]:", err);
        toast.error("Failed to load notification preferences.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [orgId, isOpen]);

  async function handleSave() {
    setSaving(true);
    try {
      await updateNotificationPreferencesAction({
        orgId,
        taskAssigned,
        workflowSuccess,
        workflowFailed,
      });
      toast.success("Notification preferences updated.");
      onClose();
    } catch (err) {
      console.error("[SAVE_NOTIFICATION_PREF_ERROR]:", err);
      toast.error(err instanceof Error ? err.message : "Failed to save preferences.");
    } finally {
      setSaving(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl p-6 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300">
              <Settings2 className="w-4 h-4 text-cyan-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Delivery Preferences
              </h3>
              <p className="text-[11px] text-zinc-500 font-mono">
                Manage organization notification channels
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900 transition-colors"
          >
            ✕
          </button>
        </div>

        {loading ? (
          <div className="py-8 flex flex-col items-center justify-center space-y-2 text-zinc-500">
            <Loader2 className="w-5 h-5 animate-spin text-zinc-400" />
            <span className="text-xs font-mono">Loading delivery preferences...</span>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider font-mono">
              In-App Notification Feed
            </div>

            {/* Task Assignment Toggle */}
            <label className="flex items-center justify-between p-3 rounded-xl border border-zinc-800/80 bg-zinc-900/40 hover:bg-zinc-900/60 cursor-pointer transition-colors">
              <div className="space-y-0.5">
                <span className="text-xs font-medium text-zinc-200 block">
                  Task Assignment
                </span>
                <span className="text-[11px] text-zinc-500 block">
                  Notify when a task is created or reassigned to you
                </span>
              </div>
              <input
                type="checkbox"
                checked={taskAssigned}
                onChange={(e) => setTaskAssigned(e.target.checked)}
                className="w-4 h-4 rounded border-zinc-700 bg-zinc-900 text-cyan-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
              />
            </label>

            {/* Workflow Success Toggle */}
            <label className="flex items-center justify-between p-3 rounded-xl border border-zinc-800/80 bg-zinc-900/40 hover:bg-zinc-900/60 cursor-pointer transition-colors">
              <div className="space-y-0.5">
                <span className="text-xs font-medium text-zinc-200 block">
                  Workflow Completion
                </span>
                <span className="text-[11px] text-zinc-500 block">
                  Notify upon successful completion of workflow runs
                </span>
              </div>
              <input
                type="checkbox"
                checked={workflowSuccess}
                onChange={(e) => setWorkflowSuccess(e.target.checked)}
                className="w-4 h-4 rounded border-zinc-700 bg-zinc-900 text-cyan-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
              />
            </label>

            {/* Workflow Failure Toggle */}
            <label className="flex items-center justify-between p-3 rounded-xl border border-zinc-800/80 bg-zinc-900/40 hover:bg-zinc-900/60 cursor-pointer transition-colors">
              <div className="space-y-0.5">
                <span className="text-xs font-medium text-zinc-200 block">
                  Workflow Failure & Intervention
                </span>
                <span className="text-[11px] text-zinc-500 block">
                  Notify on unrecoverable failures and saga intervention alerts
                </span>
              </div>
              <input
                type="checkbox"
                checked={workflowFailed}
                onChange={(e) => setWorkflowFailed(e.target.checked)}
                className="w-4 h-4 rounded border-zinc-700 bg-zinc-900 text-cyan-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
              />
            </label>

            {/* Email Channel (Explicit FC-006 Deferral Notice) */}
            <div className="pt-2 border-t border-zinc-800/80 space-y-2">
              <div className="text-xs font-medium text-zinc-400 uppercase tracking-wider font-mono">
                Email Delivery Channel
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl border border-zinc-800/50 bg-zinc-900/20 opacity-75">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-zinc-500" />
                    <span className="text-xs font-medium text-zinc-400">
                      Resend Email Dispatch
                    </span>
                  </div>
                  <span className="text-[11px] text-zinc-600 block">
                    Domain verification deferred per owner acceptance (FC-006)
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  DEFERRED
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-3 py-1.5 rounded-lg border border-zinc-800 hover:bg-zinc-900 text-zinc-400 hover:text-zinc-200 text-xs font-mono transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || loading}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-mono font-medium transition-colors disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>Save Preferences</span>
          </button>
        </div>
      </div>
    </div>
  );
}
