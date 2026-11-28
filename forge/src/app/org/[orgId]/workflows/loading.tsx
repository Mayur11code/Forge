// src/app/org/[orgId]/workflows/loading.tsx
import { PageHeaderSkeleton, CardGridSkeleton } from "@/components/ui/Skeletons";

export default function WorkflowsLoading() {
  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      <PageHeaderSkeleton hasButton={true} />
      <CardGridSkeleton count={6} />
    </div>
  );
}
