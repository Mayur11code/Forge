"use client";

import React, { useState, useEffect, useCallback, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { OrgSwitcher, type OrgSummary } from "./OrgSwitcher";
import { NotificationPopover } from "@/features/notifications/components/NotificationPopover";
import { Search, X, Command } from "lucide-react";
import { useDebouncedCallback } from "use-debounce";

interface WorkspaceContentShellProps {
  orgId: string;
  currentOrg: OrgSummary;
  orgSummaries: OrgSummary[];
  children: React.ReactNode;
}

export function WorkspaceContentShell({
  orgId,
  currentOrg,
  orgSummaries,
  children,
}: WorkspaceContentShellProps) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const currentQuery = searchParams.get("query") || "";
  const [searchTerm, setSearchTerm] = useState(currentQuery);

  useEffect(() => {
    setSearchTerm(searchParams.get("query") || "");
  }, [searchParams]);

  // Derive current route section title
  const getSectionTitle = () => {
    if (pathname.includes("/dashboard")) return "OVERVIEW";
    if (pathname.includes("/tasks")) return "TASKS";
    if (pathname.includes("/workflows")) return "WORKFLOWS";
    if (pathname.includes("/projects")) return "PROJECTS";
    if (pathname.includes("/ai")) return "AI ASSISTANT";
    if (pathname.includes("/audit")) return "AUDIT LOG";
    if (pathname.includes("/settings")) return "SETTINGS";
    if (pathname.includes("/members")) return "MEMBERS";
    if (pathname.includes("/runs")) return "RUNS";
    return "WORKSPACE";
  };

  const handleSearchDebounced = useDebouncedCallback((term: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (term.trim()) {
      params.set("query", term.trim());
      params.delete("page");
    } else {
      params.delete("query");
    }

    // If on tasks or runs page, update current view; otherwise navigate to tasks
    const targetPath = pathname.includes("/tasks") || pathname.includes("/runs") || pathname.includes("/projects")
      ? pathname
      : `/org/${orgId}/tasks`;

    startTransition(() => {
      const qs = params.toString();
      router.replace(qs ? `${targetPath}?${qs}` : targetPath, { scroll: false });
    });
  }, 300);

  const handleClearSearch = () => {
    setSearchTerm("");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("query");
    startTransition(() => {
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  };

  // Keyboard shortcut listener for ⌘K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        const searchInput = document.getElementById("global-workspace-search");
        searchInput?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Detect if the user is on the visual workflow canvas editor
  const isWorkflowCanvas =
    pathname.includes("/workflows/") &&
    (pathname.endsWith("/new") || pathname.split("/workflows/")[1]?.length > 0);

  if (isWorkflowCanvas) {
    return (
      <div className="flex-1 flex flex-col h-full w-full overflow-hidden relative">
        {children}
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative">
      {/* Top Workspace Header - CAS Nostalgic Minimalist Framing with Integrated Search */}
      <header className="relative z-50 h-16 border-b border-white/[0.06] bg-[#08080a]/85 backdrop-blur-2xl flex items-center justify-between px-6 sm:px-8 shrink-0">
        <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-white/15 to-transparent absolute top-0 left-0 right-0 pointer-events-none" />

        {/* Left: Organization Switcher & Section Context */}
        <div className="flex items-center gap-3">
          <OrgSwitcher currentOrg={currentOrg} organizations={orgSummaries} />
          
          <div className="hidden lg:flex items-center gap-2 pl-3 border-l border-white/[0.06]">
            <span className="text-[10px] font-mono tracking-[0.25em] text-zinc-500 uppercase">
              {getSectionTitle()}
            </span>
          </div>
        </div>

        {/* Center: Relocated Global Workspace Search Bar */}
        <div className="flex-1 max-w-sm sm:max-w-md mx-4 hidden md:block">
          <div className="relative group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500 group-focus-within:text-zinc-200 transition-colors" />
            <input
              id="global-workspace-search"
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                handleSearchDebounced(e.target.value);
              }}
              placeholder="Search tasks, runs, telemetry..."
              className="w-full pl-9 pr-14 py-1.5 text-xs font-mono rounded-xl bg-zinc-900/40 border border-white/[0.08] text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400/20 transition-all"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {searchTerm ? (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="p-0.5 text-zinc-500 hover:text-zinc-200 transition-colors"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-mono text-zinc-500 bg-zinc-800/60 border border-white/[0.08] rounded">
                  <Command className="w-2.5 h-2.5" /> K
                </kbd>
              )}
            </div>
          </div>
        </div>

        {/* Right: Operational Status Beacon & Notifications Bell */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-full border border-white/[0.06] bg-zinc-900/30 text-[10px] font-mono text-zinc-400">
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-300 animate-pulse" />
            <span className="tracking-widest uppercase">LIVE</span>
          </div>

          <NotificationPopover orgId={orgId} />
        </div>
      </header>

      {/* Scrollable Standard Content Area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar relative">
        <div className="max-w-7xl mx-auto p-6 md:p-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
          {children}
        </div>
      </div>
    </div>
  );
}
