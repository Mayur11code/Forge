// src/app/org/[orgId]/audit/page.tsx
import React from "react";
import { notFound } from "next/navigation";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { AuditLogTable } from "@/features/audit/components/AuditLogTable";

export default async function AuditPage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;
  const access = await getOrgAccess(orgId);

  if (!access) {
    notFound();
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Security & Execution Audit
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Immutable organizational record of workflow executions, saga rollbacks, and security events for{" "}
            <span className="text-zinc-200 font-medium">{access.organization.name}</span>.
          </p>
        </div>

        <div className="text-xs text-zinc-400 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-lg shrink-0">
          Tenant: <span className="text-zinc-200 font-medium">{access.organization.name}</span>
        </div>
      </div>

      {/* Main Audit Log Table */}
      <AuditLogTable orgId={orgId} />
    </div>
  );
}
