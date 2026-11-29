// src/app/org/[orgId]/workflows/page.tsx
import { db } from "@/lib/prisma/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { EmptyState } from "@/components/ui/EmptyState";
import { Workflow, Plus, ArrowRight } from "lucide-react";

export default async function WorkflowsDashboard({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;
  const access = await getOrgAccess(orgId);
  if (!access) {
    notFound();
  }

  // 1. Fetch all workflows for this tenant from the database
  const workflows = await db.workflow.findMany({
    where: { orgId: access.organization.id },
    orderBy: { createdAt: "desc" },
    include: {
      publishedVersion: {
        select: {
          versionNumber: true,
        },
      },
    },
  });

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
            <span className="text-zinc-200 font-medium">{access.organization.name}</span>.
          </p>
        </div>

        <Link
          href={`/org/${orgId}/workflows/new`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white font-mono text-xs font-semibold px-4 py-2 transition-all shadow-[0_0_20px_rgba(99,102,241,0.35)] shrink-0"
        >
          <Plus size={14} />
          <span>New Workflow</span>
        </Link>
      </div>

      {/* Grid of DAGs */}
      {workflows.length === 0 ? (
        <EmptyState
          icon={Workflow}
          title="No workflows created yet"
          description="Construct visual orchestrations with triggers, action blades, and transactional sagas."
          action={{
            label: "Create First Workflow",
            href: `/org/${orgId}/workflows/new`,
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {workflows.map((wf) => (
            <Link
              key={wf.id}
              href={`/org/${orgId}/workflows/${wf.id}`}
              className="group rounded-xl border border-white/[0.08] bg-[#0c0c12]/80 p-5 hover:border-white/[0.18] hover:bg-[#111118] transition-all flex flex-col justify-between shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 group-hover:text-zinc-200 transition-colors">
                    <Workflow size={15} />
                  </div>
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
                      ? `v${wf.publishedVersion.versionNumber} · ${wf.isActive ? "Active" : "Paused"}`
                      : "Draft"}
                  </span>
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
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
