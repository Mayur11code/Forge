import WorkflowBuilder from '@/features/organizations/components/workflow/WorkflowCanvas';
import { getOrgAccess } from '@/features/organizations/getOrgAccess';
import { notFound } from 'next/navigation';

export default async function NewWorkflowPage({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const access = await getOrgAccess(orgId);
  if (!access) notFound();

  return (
    <div className="flex-1 flex flex-col h-full w-full overflow-hidden bg-[#07070a] relative">
      <WorkflowBuilder />
    </div>
  );
}
