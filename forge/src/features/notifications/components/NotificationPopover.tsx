// src/features/notifications/components/NotificationPopover.tsx
"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  getNotificationsAction,
  getUnreadNotificationCountAction,
  markNotificationReadAction,
  markAllNotificationsReadAction,
} from "@/app/actions/notifications";
import { NotificationPreferencesModal } from "./NotificationPreferencesModal";
import {
  Bell,
  Check,
  CheckCheck,
  CheckSquare,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  SlidersHorizontal,
  X,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  actionUrl?: string | null;
  createdAt: Date | string;
}

interface NotificationPopoverProps {
  orgId: string;
}

export function NotificationPopover({ orgId }: NotificationPopoverProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);

  const popoverRef = useRef<HTMLDivElement>(null);

  // Poll / fetch count
  const fetchUnreadCount = useCallback(async () => {
    try {
      const count = await getUnreadNotificationCountAction({ orgId });
      setUnreadCount(count);
    } catch {
      // Graceful fallback
    }
  }, [orgId]);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const items = await getNotificationsAction({ orgId, limit: 30 });
      setNotifications(items);
      const unread = items.filter((n) => !n.isRead).length;
      setUnreadCount(unread);
    } catch (err) {
      console.error("[LOAD_NOTIFICATIONS_ERROR]:", err);
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void fetchUnreadCount();
    const interval = setInterval(() => {
      void fetchUnreadCount();
    }, 15000); // 15s gentle polling for fresh notification counts
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  // Load list when popover opens
  useEffect(() => {
    if (isOpen) {
      void loadNotifications();
    }
  }, [isOpen, loadNotifications]);

  // Click outside to close
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  async function handleMarkOneRead(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    try {
      await markNotificationReadAction({ orgId, notificationId: id });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      console.error("[MARK_READ_ERROR]:", err);
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsReadAction({ orgId });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      toast.success("All notifications marked as read.");
    } catch (err) {
      console.error("[MARK_ALL_READ_ERROR]:", err);
      toast.error("Failed to mark all as read.");
    }
  }

  async function handleItemClick(notif: NotificationItem) {
    if (!notif.isRead) {
      try {
        await markNotificationReadAction({ orgId, notificationId: notif.id });
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // Continue navigation
      }
    }

    if (notif.actionUrl) {
      setIsOpen(false);
      router.push(notif.actionUrl);
    }
  }

  function getNotificationIcon(type: string) {
    switch (type) {
      case "TASK_ASSIGNED":
        return <CheckSquare className="w-4 h-4 text-zinc-200 shrink-0" />;
      case "WORKFLOW_COMPLETED":
        return <CheckCircle2 className="w-4 h-4 text-zinc-300 shrink-0" />;
      case "WORKFLOW_FAILED":
        return <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />;
      case "WORKFLOW_REQUIRES_INTERVENTION":
        return <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />;
      default:
        return <Bell className="w-4 h-4 text-zinc-400 shrink-0" />;
    }
  }

  function formatRelativeTime(dateInput: Date | string) {
    try {
      const d = new Date(dateInput);
      const diffMs = Date.now() - d.getTime();
      const diffSec = Math.floor(diffMs / 1000);
      if (diffSec < 60) return "just now";
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHours = Math.floor(diffMin / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.floor(diffHours / 24);
      return `${diffDays}d ago`;
    } catch {
      return "recently";
    }
  }

  return (
    <div className="relative" ref={popoverRef}>
      {/* Bell Button */}
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative p-2 rounded-xl border border-white/[0.08] bg-zinc-950/60 hover:bg-zinc-900 text-zinc-400 hover:text-zinc-100 transition-all duration-200"
        title="Notifications"
        aria-label="Open notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span
            data-testid="unread-badge"
            className="absolute -top-1 -right-1 px-1.5 py-0.2 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-zinc-100 text-[10px] font-mono font-bold text-zinc-950 shadow-[0_0_12px_rgba(255,255,255,0.3)] animate-in zoom-in-50 duration-200"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* Popover Feed */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-[#09090b]/95 border border-white/[0.08] shadow-[0_25px_70px_rgba(0,0,0,0.95)] backdrop-blur-2xl overflow-hidden z-[110] flex flex-col max-h-[calc(100vh-5rem)] animate-in fade-in slide-in-from-top-2 duration-200">
          {/* Subtle Top Monochrome Hairline Accent */}
          <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-white/20 to-transparent" />

          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06] bg-zinc-900/30">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-white tracking-tight">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.1] text-[10px] font-mono text-zinc-300">
                  {unreadCount} unread
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  onClick={handleMarkAllRead}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                onClick={() => setIsPreferencesOpen(true)}
                className="p-1 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors"
                title="Delivery preferences"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Feed Content */}
          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04] custom-scrollbar">
            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center space-y-2 text-zinc-500">
                <Loader2 className="w-5 h-5 animate-spin text-zinc-400" />
                <span className="text-xs font-mono">Syncing notification feed...</span>
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-12 px-6 flex flex-col items-center justify-center text-center space-y-2">
                <div className="p-2.5 rounded-full bg-zinc-900 border border-white/[0.08] text-zinc-500">
                  <Bell className="w-5 h-5" />
                </div>
                <p className="text-xs font-medium text-zinc-200">All caught up</p>
                <p className="text-[11px] text-zinc-500 max-w-xs font-light">
                  No notifications for task assignments or workflow runs.
                </p>
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleItemClick(notif)}
                  className={`group flex items-start gap-3 p-3.5 hover:bg-white/[0.03] transition-colors cursor-pointer relative ${
                    !notif.isRead ? "bg-white/[0.02]" : ""
                  }`}
                >
                  <div className="p-1.5 rounded-lg bg-zinc-900 border border-white/[0.08] shrink-0 mt-0.5">
                    {getNotificationIcon(notif.type)}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-xs font-medium truncate ${
                          notif.isRead ? "text-zinc-400" : "text-zinc-100"
                        }`}
                      >
                        {notif.title}
                      </p>
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                        {formatRelativeTime(notif.createdAt)}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-400 font-light leading-snug line-clamp-2">
                      {notif.body}
                    </p>

                    {notif.actionUrl && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-300 hover:text-white pt-0.5">
                        <span>View destination</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>

                  {/* Mark as read button */}
                  {!notif.isRead && (
                    <button
                      onClick={(e) => handleMarkOneRead(e, notif.id)}
                      className="p-1 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors shrink-0 mt-0.5"
                      title="Mark as read"
                      aria-label="Mark notification read"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2 border-t border-white/[0.06] bg-zinc-900/30 flex items-center justify-between text-[10px] font-mono text-zinc-500">
            <span className="tracking-widest uppercase">DURABLE IN-APP FEED</span>
            <button
              onClick={() => setIsPreferencesOpen(true)}
              className="text-zinc-400 hover:text-zinc-200 underline"
            >
              Settings
            </button>
          </div>
        </div>
      )}

      {/* Preferences Modal */}
      <NotificationPreferencesModal
        orgId={orgId}
        isOpen={isPreferencesOpen}
        onClose={() => setIsPreferencesOpen(false)}
      />
    </div>
  );
}
