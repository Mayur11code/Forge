"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { OrgSwitcher, type OrgSummary } from "./OrgSwitcher";
import { NotificationPopover } from "@/features/notifications/components/NotificationPopover";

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
      {/* Top Workspace Header for Standard Pages */}
      <header className="relative z-50 h-16 border-b border-white/[0.08] bg-[#09090e]/80 backdrop-blur-md flex items-center justify-between px-6 sm:px-8 shrink-0">
        <div className="flex items-center gap-3">
          <OrgSwitcher currentOrg={currentOrg} organizations={orgSummaries} />
        </div>

        {/* Right side: Notifications bell */}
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
