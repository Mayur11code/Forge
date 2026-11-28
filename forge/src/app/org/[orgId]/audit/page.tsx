// src/app/org/[orgId]/audit/page.tsx
import React from "react";
import { notFound } from "next/navigation";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { AuditLogTable } from "@/features/audit/components/AuditLogTable";
import { ShieldCheck } from "lucide-react";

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
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300">
              <ShieldCheck className="w-5 h-5 text-cyan-400" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Organization Execution & Security Audit
            </h1>
          </div>
          <p className="text-xs text-zinc-400">
            Immutable organizational record of workflow executions, saga rollbacks, operator overrides, and security events.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full border border-white/[0.08] bg-white/[0.02] text-xs font-mono text-zinc-400">
            Tenant: {access.organization.name}
          </span>
        </div>
      </div>

      {/* Main Audit Log Table */}
      <AuditLogTable orgId={orgId} />
    </div>
  );
}
