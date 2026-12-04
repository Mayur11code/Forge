// src/app/org/[orgId]/workflows/page.tsx
import { db } from "@/lib/prisma/db";
import { notFound } from "next/navigation";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { WorkflowsDashboardClient } from "@/features/organizations/components/workflow/WorkflowsDashboardClient";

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
    select: {
      id: true,
      name: true,
      description: true,
      isActive: true,
      createdAt: true,
      publishedVersion: {
        select: {
          versionNumber: true,
        },
      },
    },
  });

  return (
    <WorkflowsDashboardClient
      orgSlug={orgId}
      orgName={access.organization.name}
      initialWorkflows={workflows}
    />
  );
}
