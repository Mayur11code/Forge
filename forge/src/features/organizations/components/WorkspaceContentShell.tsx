"use client";

import React, { useState, useEffect, useRef, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { OrgSwitcher, type OrgSummary } from "./OrgSwitcher";
import { NotificationPopover } from "@/features/notifications/components/NotificationPopover";
import { Search, X, Command, ArrowRight, CheckSquare, Workflow, Activity, Shield } from "lucide-react";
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
  const [, startTransition] = useTransition();

  const currentQuery = searchParams.get("query") || "";
  const [searchTerm, setSearchTerm] = useState(currentQuery);
  const [prevQuery, setPrevQuery] = useState(currentQuery);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  if (prevQuery !== currentQuery) {
    setPrevQuery(currentQuery);
    setSearchTerm(currentQuery);
  }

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

  const navigateTo = (targetPath: string) => {
    setIsDropdownOpen(false);
    startTransition(() => {
      router.push(targetPath);
    });
  };

  const handleAskAI = (queryText: string) => {
    setIsDropdownOpen(false);
    const trimmed = queryText.trim();
    const target = trimmed
      ? `/org/${orgId}/ai?q=${encodeURIComponent(trimmed)}`
      : `/org/${orgId}/ai`;
    navigateTo(target);
  };

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Keyboard shortcut listener for ⌘K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        const searchInput = document.getElementById("global-workspace-search");
        searchInput?.focus();
        setIsDropdownOpen(true);
      } else if (e.key === "Escape") {
        setIsDropdownOpen(false);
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

  const trimmedSearch = searchTerm.trim();

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden relative">
      {/* Top Workspace Header - CAS Nostalgic Minimalist Framing */}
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

        {/* Center: Intelligent Global Search Bar with AI Autocomplete */}
        <div
          ref={searchContainerRef}
          className="flex-1 max-w-sm sm:max-w-md mx-4 hidden md:block relative"
        >
          <div className="relative group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500 group-focus-within:text-zinc-200 transition-colors" />
            <input
              id="global-workspace-search"
              type="text"
              autoComplete="off"
              value={searchTerm}
              onFocus={() => setIsDropdownOpen(true)}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                handleSearchDebounced(e.target.value);
                setIsDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && trimmedSearch) {
                  // If query looks like a question or complex prompt, route to AI directly
                  if (
                    trimmedSearch.length > 25 ||
                    trimmedSearch.endsWith("?") ||
                    trimmedSearch.toLowerCase().startsWith("how") ||
                    trimmedSearch.toLowerCase().startsWith("why") ||
                    trimmedSearch.toLowerCase().startsWith("create")
                  ) {
                    handleAskAI(trimmedSearch);
                  }
                }
              }}
              placeholder="Search tasks, telemetry, or ask AI..."
              className="w-full pl-9 pr-14 py-1.5 text-xs font-mono rounded-xl bg-zinc-900/40 border border-white/[0.08] text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-400/20 transition-all shadow-sm"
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

          {/* Autocomplete & AI Fallback Flyout */}
          {isDropdownOpen && (
            <div className="absolute left-0 right-0 top-full mt-2 rounded-2xl bg-[#09090d]/98 border border-white/[0.1] shadow-[0_24px_50px_rgba(0,0,0,0.9)] p-2 z-[100] animate-in fade-in zoom-in-95 duration-150 backdrop-blur-2xl">
              {trimmedSearch ? (
                <div className="space-y-1">
                  {/* Category Filter Matches */}
                  <div className="px-2.5 py-1 text-[9px] font-mono uppercase tracking-[0.2em] text-zinc-500 border-b border-white/[0.05] flex items-center justify-between">
                    <span>Direct Scopes</span>
                    <span>ENTER TO SELECT</span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(`/org/${orgId}/tasks?query=${encodeURIComponent(trimmedSearch)}`)
                    }
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs font-mono text-zinc-300 hover:text-white hover:bg-white/[0.05] transition-all group"
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <CheckSquare className="w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-200 shrink-0" />
                      <span className="truncate">Tasks matching &quot;{trimmedSearch}&quot;</span>
                    </div>
                    <ArrowRight className="w-3 h-3 text-zinc-600 group-hover:text-zinc-300 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(`/org/${orgId}/workflows?query=${encodeURIComponent(trimmedSearch)}`)
                    }
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs font-mono text-zinc-300 hover:text-white hover:bg-white/[0.05] transition-all group"
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <Workflow className="w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-200 shrink-0" />
                      <span className="truncate">Workflows matching &quot;{trimmedSearch}&quot;</span>
                    </div>
                    <ArrowRight className="w-3 h-3 text-zinc-600 group-hover:text-zinc-300 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      navigateTo(`/org/${orgId}/runs?query=${encodeURIComponent(trimmedSearch)}`)
                    }
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs font-mono text-zinc-300 hover:text-white hover:bg-white/[0.05] transition-all group"
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <Activity className="w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-200 shrink-0" />
                      <span className="truncate">Runs & Telemetry matching &quot;{trimmedSearch}&quot;</span>
                    </div>
                    <ArrowRight className="w-3 h-3 text-zinc-600 group-hover:text-zinc-300 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>

                  {/* AI Fallback Option */}
                  <div className="pt-1.5 mt-1 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => handleAskAI(trimmedSearch)}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] hover:border-white/25 transition-all group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <span className="px-1.5 py-0.5 rounded-md bg-white text-zinc-950 font-mono text-[9px] font-bold tracking-wider shrink-0">
                          F // AI
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-semibold text-zinc-100 truncate group-hover:text-white">
                            Ask AI: &quot;{trimmedSearch}&quot;
                          </span>
                          <span className="text-[10px] text-zinc-500 font-mono truncate">
                            Synthesize neural answer across tasks & workflows
                          </span>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-white shrink-0 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                  </div>
                </div>
              ) : (
                /* Empty state: suggested quick jumps */
                <div className="space-y-1">
                  <div className="px-2.5 py-1 text-[9px] font-mono uppercase tracking-[0.2em] text-zinc-500 border-b border-white/[0.05]">
                    Quick Navigation
                  </div>

                  <button
                    type="button"
                    onClick={() => navigateTo(`/org/${orgId}/tasks`)}
                    className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-left text-xs font-mono text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <CheckSquare className="w-3.5 h-3.5 text-zinc-500" />
                      <span>Workspace Tasks</span>
                    </div>
                    <span className="text-[9px] font-mono text-zinc-600">[ TASKS ]</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo(`/org/${orgId}/workflows`)}
                    className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-left text-xs font-mono text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <Workflow className="w-3.5 h-3.5 text-zinc-500" />
                      <span>DAG Automations</span>
                    </div>
                    <span className="text-[9px] font-mono text-zinc-600">[ WORKFLOWS ]</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo(`/org/${orgId}/audit`)}
                    className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-left text-xs font-mono text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-zinc-500" />
                      <span>Security Audit Log</span>
                    </div>
                    <span className="text-[9px] font-mono text-zinc-600">[ AUDIT ]</span>
                  </button>

                  <div className="pt-1.5 mt-1 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => handleAskAI("")}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs font-mono text-zinc-300 hover:text-white bg-white/[0.02] hover:bg-white/[0.06] border border-white/[0.06] transition-all"
                    >
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-white text-zinc-950 font-mono text-[9px] font-bold">
                          F // AI
                        </span>
                        <span>Open AI Intelligence Studio</span>
                      </div>
                      <ArrowRight className="w-3 h-3 text-zinc-500" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Notifications Bell (LIVE status pill removed) */}
        <div className="flex items-center gap-3">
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
