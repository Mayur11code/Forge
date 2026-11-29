"use client";

import { Task } from "@prisma/client";
import React, { useState, useEffect } from "react";
import { Plus, X, Loader2, Sparkles, AlertCircle, User, Flag, AlignLeft } from "lucide-react";
import { TaskFilterMember } from "@/features/tasks/components/TaskFilters";

export type TaskCreatePayload = {
  title: string;
  description?: string;
  priority?: "LOW" | "MEDIUM" | "HIGH";
  assigneeId?: string | null;
};

type CreateTaskResponse = {
  success: boolean;
  task?: Task;
  error?: string;
  remaining?: number;
  reset?: number;
};

type CreateTaskFormProps = {
  onCreate: (payload: TaskCreatePayload | string) => Promise<CreateTaskResponse | undefined>;
  members?: TaskFilterMember[];
};

export default function CreateTaskForm({ onCreate, members }: CreateTaskFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [assigneeId, setAssigneeId] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [localCount, setLocalCount] = useState(0);
  const [windowStart, setWindowStart] = useState(0);

  const LIMIT = 5;
  const WINDOW = 10000; // 10 seconds

  // Handle ESC key to dismiss
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const now = Date.now();
    const windowExpired = windowStart === 0 || now - windowStart > WINDOW;
    const countInWindow = windowExpired ? 0 : localCount;

    if (windowExpired) {
      setWindowStart(now);
      setLocalCount(0);
    }

    if (countInWindow >= LIMIT) {
      setRateLimited(true);
      const waitTime = WINDOW - (now - windowStart);
      setTimeout(() => {
        setRateLimited(false);
      }, waitTime);
      setErrorMessage("Rate limit reached. Please wait a few seconds before adding more tasks.");
      return;
    }

    setLocalCount((prev) => prev + 1);

    const cleanTitle = title.trim();
    if (cleanTitle.length < 3) {
      setErrorMessage("Task title must be at least 3 characters.");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: TaskCreatePayload = {
        title: cleanTitle,
        description: description.trim() || undefined,
        priority,
        assigneeId: assigneeId || undefined,
      };

      const result = await onCreate(payload);

      if (result?.error === "RATE_LIMIT") {
        setRateLimited(true);
        const waitTime = result.reset ? result.reset - Date.now() : 10000;
        setTimeout(() => {
          setRateLimited(false);
        }, waitTime);
        setErrorMessage("Rate limit hit. Please wait a few seconds.");
      } else if (result?.success) {
        // Reset form and close
        setTitle("");
        setDescription("");
        setPriority("MEDIUM");
        setAssigneeId("");
        setIsOpen(false);
      } else if (result?.error) {
        setErrorMessage(result.error);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Something went wrong. Try again.";
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div>
      {/* Trigger: Haute-Minimalist Add Task Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-mono text-xs font-semibold px-4 py-2.5 transition-all shadow-[0_0_20px_rgba(255,255,255,0.12)] active:scale-[0.98] w-fit"
        >
          <Plus size={15} />
          <span>Add Task</span>
        </button>

        <div className="text-[11px] font-mono text-zinc-500 hidden sm:block">
          Press to configure title, priority, instructions, and assignee
        </div>
      </div>

      {/* Task Configuration Modal Dialog */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="task-config-title"
          className="fixed inset-0 z-[9999] overflow-y-auto bg-black/90 backdrop-blur-2xl p-4 sm:p-6 flex min-h-full items-center justify-center animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) setIsOpen(false);
          }}
        >
          <div className="relative w-full max-w-lg flex flex-col rounded-2xl bg-[#09090b] border border-white/[0.08] shadow-[0_25px_80px_rgba(0,0,0,0.95)] overflow-hidden my-auto">
            {/* Top Monochrome Hairline Accent */}
            <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-white/20 to-transparent" />

            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06] bg-zinc-900/30">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono tracking-[0.25em] text-zinc-500 uppercase">
                    [ TASK CONFIGURATION ]
                  </span>
                </div>
                <h3 id="task-config-title" className="text-base font-light tracking-tight text-white mt-0.5">
                  Create & Configure Task
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                disabled={isSubmitting}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors"
                title="Cancel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {errorMessage && (
                <div className="flex items-start gap-2 p-3 rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-300 text-xs font-mono">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Title Field */}
              <div className="space-y-1.5">
                <label
                  htmlFor="task-title-input"
                  className="block text-[11px] font-mono font-medium uppercase tracking-widest text-zinc-300"
                >
                  Task Title <span className="text-zinc-500">*</span>
                </label>
                <input
                  id="task-title-input"
                  type="text"
                  required
                  minLength={3}
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Implement resilient circuit breaker for Redis cache"
                  autoFocus
                  className="w-full rounded-xl border border-white/[0.08] bg-zinc-900/40 px-3.5 py-2.5 text-xs font-sans text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400/20 transition-all"
                />
              </div>

              {/* Description Field */}
              <div className="space-y-1.5">
                <label
                  htmlFor="task-desc-input"
                  className="block text-[11px] font-mono font-medium uppercase tracking-widest text-zinc-300 flex items-center gap-1.5"
                >
                  <AlignLeft className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Specifications & Context</span>
                  <span className="text-zinc-500 font-normal lowercase tracking-normal">(optional)</span>
                </label>
                <textarea
                  id="task-desc-input"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detailed instructions, acceptance criteria, or operational context..."
                  className="w-full rounded-xl border border-white/[0.08] bg-zinc-900/40 px-3.5 py-2.5 text-xs font-sans text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400/20 transition-all resize-none"
                />
              </div>

              {/* Priority & Assignee Controls (Side-by-side on sm) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Priority Selection */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-mono font-medium uppercase tracking-widest text-zinc-300 flex items-center gap-1.5">
                    <Flag className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Priority Level</span>
                  </label>
                  <div className="flex items-center gap-1.5 bg-zinc-900/40 border border-white/[0.08] p-1 rounded-xl">
                    {(["LOW", "MEDIUM", "HIGH"] as const).map((lvl) => {
                      const isSelected = priority === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setPriority(lvl)}
                          className={`flex-1 py-1.5 rounded-lg text-[10px] font-mono font-medium uppercase tracking-wider transition-all ${
                            isSelected
                              ? "bg-zinc-100 text-zinc-950 font-bold shadow-sm"
                              : "text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Assignee Selection */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="task-assignee-select"
                    className="block text-[11px] font-mono font-medium uppercase tracking-widest text-zinc-300 flex items-center gap-1.5"
                  >
                    <User className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Assignee</span>
                  </label>
                  <select
                    id="task-assignee-select"
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.08] bg-zinc-900/40 px-3 py-2 text-xs font-mono text-zinc-200 focus:outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400/20 transition-all cursor-pointer"
                  >
                    <option value="">Unassigned</option>
                    {members?.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name || m.email || m.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between">
                <div className="text-[10px] font-mono text-zinc-500">
                  Press <kbd className="px-1 py-0.5 rounded bg-zinc-800 border border-white/[0.06]">ESC</kbd> to dismiss
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-xl border border-zinc-800 hover:border-zinc-700 bg-transparent hover:bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 text-xs font-mono transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={title.trim().length < 3 || isSubmitting || rateLimited}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-mono text-xs font-semibold tracking-wide transition-all shadow-[0_0_20px_rgba(255,255,255,0.12)] active:scale-[0.98] disabled:opacity-40"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Creating...</span>
                      </>
                    ) : (
                      <span>{rateLimited ? "Please wait..." : "Create Task"}</span>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
