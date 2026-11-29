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
    <div className="w-full flex-1 flex flex-col animate-in fade-in duration-300">
      <UnifiedChatWorkspace orgSlug={orgId} />
    </div>
  );
}
