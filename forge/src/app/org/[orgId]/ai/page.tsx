// src/app/org/[orgId]/ai/page.tsx
import { UnifiedChatWorkspace } from "@/features/organizations/components/ai/UnifiedChatWorkspace";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { notFound } from "next/navigation";

export default async function AiWorkspacePage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;
  const orgAccess = await getOrgAccess(orgId);

  if (!orgAccess) {
    notFound();
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            AI Assistant & Intelligence
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Query project data, inspect workflows, and collaborate on automated actions with human-in-the-loop approval for{" "}
            <span className="text-zinc-200 font-medium">{orgAccess.organization.name}</span>.
          </p>
        </div>

        <div className="text-xs text-zinc-400 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-lg shrink-0">
          Tenant: <span className="text-zinc-200 font-medium">{orgAccess.organization.name}</span>
        </div>
      </div>

      <UnifiedChatWorkspace orgSlug={orgId} />
    </div>
  );
}
