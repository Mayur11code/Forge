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
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
          AI Assistant & Intelligence
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Query project data, inspect workflows, and collaborate on automated actions with human-in-the-loop approval.
        </p>
      </div>

      <UnifiedChatWorkspace orgSlug={orgId} />
    </div>
  );
}