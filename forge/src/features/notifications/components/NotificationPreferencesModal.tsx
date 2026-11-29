// src/features/notifications/components/NotificationPreferencesModal.tsx
"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  getNotificationPreferencesAction,
  updateNotificationPreferencesAction,
} from "@/app/actions/notifications";
import { Settings2, Check, Mail, Loader2, X, Bell, BellOff, ShieldAlert, Sparkles } from "lucide-react";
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
  const [isMounted, setIsMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [taskAssigned, setTaskAssigned] = useState(true);
  const [workflowSuccess, setWorkflowSuccess] = useState(true);
  const [workflowFailed, setWorkflowFailed] = useState(true);

  useEffect(() => {
    setIsMounted(true);
  }, []);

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

  // Handle ESC key to dismiss
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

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

  if (!isOpen || !isMounted) return null;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notification-pref-title"
      className="fixed inset-0 z-[99999] overflow-y-auto bg-black/90 backdrop-blur-2xl p-4 sm:p-6 flex min-h-full items-center justify-center animate-in fade-in duration-300"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg max-h-[calc(100vh-2.5rem)] flex flex-col rounded-2xl bg-[#09090b] border border-white/[0.08] shadow-[0_25px_80px_rgba(0,0,0,0.95)] overflow-hidden my-auto">
        {/* Subtle Top Monochrome Hairline Accent */}
        <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-white/20 to-transparent" />

        {/* Sticky Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06] bg-[#09090b]/80 backdrop-blur-xl shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900/80 border border-white/[0.08] text-zinc-300">
              <Settings2 className="w-4 h-4 text-zinc-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 id="notification-pref-title" className="text-sm font-medium tracking-tight text-white">
                  Delivery Preferences
                </h3>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.1] text-zinc-300 font-medium uppercase tracking-widest">
                  Live
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 font-light mt-0.5">
                Multi-tenant event routing & delivery channel preferences
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-5 custom-scrollbar flex-1 min-h-0">
          {loading ? (
            <div className="py-14 flex flex-col items-center justify-center space-y-2 text-zinc-500">
              <Loader2 className="w-5 h-5 animate-spin text-zinc-400" />
              <span className="text-xs font-mono">Loading dispatch rules...</span>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono tracking-[0.2em] text-zinc-500 uppercase font-medium flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-zinc-400" />
                  <span>In-App Event Routing</span>
                </span>
                <span className="text-[10px] font-mono text-zinc-600 tracking-wider">
                  Pusher Realtime + Durable Feed
                </span>
              </div>

              {/* Task Assignment Toggle */}
              <label className={`flex items-center justify-between p-4 rounded-xl border transition-all cursor-pointer ${
                taskAssigned
                  ? "border-white/[0.14] bg-white/[0.03] shadow-[0_0_20px_rgba(255,255,255,0.02)]"
                  : "border-zinc-800/60 bg-zinc-900/20 hover:border-zinc-700/60 hover:bg-zinc-900/40"
              }`}>
                <div className="space-y-1 pr-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-zinc-100">
                      Task Assignment
                    </span>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-medium uppercase tracking-wider ${
                      taskAssigned
                        ? "bg-white/[0.08] text-zinc-200 border border-white/[0.12]"
                        : "bg-zinc-900 text-zinc-500 border border-zinc-800"
                    }`}>
                      {taskAssigned ? "Active" : "Muted"}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 font-light leading-relaxed">
                    Trigger instant alerts when a task is created or reassigned to your account within this workspace.
                  </p>
                </div>
                
                {/* Nostalgic Minimalist Switch */}
                <div className="relative inline-flex items-center shrink-0">
                  <input
                    type="checkbox"
                    checked={taskAssigned}
                    onChange={(e) => setTaskAssigned(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className={`w-10 h-5 rounded-full transition-colors relative ${
                    taskAssigned ? "bg-zinc-100 shadow-[0_0_10px_rgba(255,255,255,0.25)]" : "bg-zinc-800/80 border border-zinc-700/70"
                  }`}>
                    <div className={`w-4 h-4 rounded-full transition-transform absolute top-0.5 ${
                      taskAssigned ? "left-5.5 translate-x-0 bg-zinc-950" : "left-0.5 bg-zinc-400"
                    }`} />
                  </div>
                </div>
              </label>

              {/* Workflow Success Toggle */}
              <label className={`flex items-center justify-between p-4 rounded-xl border transition-all cursor-pointer ${
                workflowSuccess
                  ? "border-white/[0.14] bg-white/[0.03] shadow-[0_0_20px_rgba(255,255,255,0.02)]"
                  : "border-zinc-800/60 bg-zinc-900/20 hover:border-zinc-700/60 hover:bg-zinc-900/40"
              }`}>
                <div className="space-y-1 pr-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-zinc-100">
                      Workflow Completion
                    </span>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-medium uppercase tracking-wider ${
                      workflowSuccess
                        ? "bg-white/[0.08] text-zinc-200 border border-white/[0.12]"
                        : "bg-zinc-900 text-zinc-500 border border-zinc-800"
                    }`}>
                      {workflowSuccess ? "Active" : "Muted"}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 font-light leading-relaxed">
                    Receive completion notifications with execution SLAs upon successful automated workflow runs.
                  </p>
                </div>

                {/* Nostalgic Minimalist Switch */}
                <div className="relative inline-flex items-center shrink-0">
                  <input
                    type="checkbox"
                    checked={workflowSuccess}
                    onChange={(e) => setWorkflowSuccess(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className={`w-10 h-5 rounded-full transition-colors relative ${
                    workflowSuccess ? "bg-zinc-100 shadow-[0_0_10px_rgba(255,255,255,0.25)]" : "bg-zinc-800/80 border border-zinc-700/70"
                  }`}>
                    <div className={`w-4 h-4 rounded-full transition-transform absolute top-0.5 ${
                      workflowSuccess ? "left-5.5 translate-x-0 bg-zinc-950" : "left-0.5 bg-zinc-400"
                    }`} />
                  </div>
                </div>
              </label>

              {/* Workflow Failure Toggle */}
              <label className={`flex items-center justify-between p-4 rounded-xl border transition-all cursor-pointer ${
                workflowFailed
                  ? "border-white/[0.14] bg-white/[0.03] shadow-[0_0_20px_rgba(255,255,255,0.02)]"
                  : "border-zinc-800/60 bg-zinc-900/20 hover:border-zinc-700/60 hover:bg-zinc-900/40"
              }`}>
                <div className="space-y-1 pr-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-zinc-100">
                      Workflow Failure & Intervention
                    </span>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-medium uppercase tracking-wider ${
                      workflowFailed
                        ? "bg-white/[0.08] text-zinc-200 border border-white/[0.12]"
                        : "bg-zinc-900 text-zinc-500 border border-zinc-800"
                    }`}>
                      {workflowFailed ? "Active" : "Muted"}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 font-light leading-relaxed">
                    High-priority dispatch for workflow runtime aborts, compensation reversals, and unrecoverable node errors.
                  </p>
                </div>

                {/* Nostalgic Minimalist Switch */}
                <div className="relative inline-flex items-center shrink-0">
                  <input
                    type="checkbox"
                    checked={workflowFailed}
                    onChange={(e) => setWorkflowFailed(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className={`w-10 h-5 rounded-full transition-colors relative ${
                    workflowFailed ? "bg-zinc-100 shadow-[0_0_10px_rgba(255,255,255,0.25)]" : "bg-zinc-800/80 border border-zinc-700/70"
                  }`}>
                    <div className={`w-4 h-4 rounded-full transition-transform absolute top-0.5 ${
                      workflowFailed ? "left-5.5 translate-x-0 bg-zinc-950" : "left-0.5 bg-zinc-400"
                    }`} />
                  </div>
                </div>
              </label>

              {/* Secondary Email Delivery Channel */}
              <div className="pt-3 border-t border-white/[0.06] space-y-2">
                <span className="text-[10px] font-mono tracking-[0.2em] text-zinc-500 uppercase font-medium flex items-center gap-1.5">
                  <Mail className="w-3 h-3 text-zinc-400" />
                  <span>Outbound Email Channel</span>
                </span>
                <div className="flex items-center justify-between p-3.5 rounded-xl border border-white/[0.06] bg-zinc-900/30">
                  <div className="space-y-0.5 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-zinc-200">
                        Resend Transactional Dispatch
                      </span>
                    </div>
                    <span className="text-[11px] text-zinc-400 block leading-tight font-light">
                      Domain verification deferred per owner acceptance (FC-006)
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-white/[0.06] text-zinc-400 border border-white/[0.08] tracking-widest shrink-0">
                    DEFERRED
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/[0.06] bg-[#09090b]/90 shrink-0">
          <div className="text-[11px] text-zinc-500 font-mono hidden sm:block">
            Tenant: <span className="text-zinc-400 font-medium">{orgId}</span>
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <button
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl border border-zinc-800 hover:border-zinc-700 bg-transparent hover:bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 text-xs font-mono transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || loading}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-mono font-medium tracking-tight transition-all shadow-[0_0_20px_rgba(255,255,255,0.12)] disabled:opacity-40 active:scale-[0.98]"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>Save Preferences</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}

export default NotificationPreferencesModal;
