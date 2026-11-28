// src/app/org/[orgId]/tasks/loading.tsx
import { PageHeaderSkeleton, TableSkeleton, Skeleton } from "@/components/ui/Skeletons";

export default function TasksLoading() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto p-2 animate-in fade-in duration-200">
      <PageHeaderSkeleton hasButton={false} />

      {/* Task Filters Bar Skeleton */}
      <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl border border-zinc-800/80 bg-zinc-900/20">
        <Skeleton className="h-8 w-48 rounded-lg" />
        <Skeleton className="h-8 w-28 rounded-lg" />
        <Skeleton className="h-8 w-28 rounded-lg" />
        <Skeleton className="h-8 w-28 rounded-lg" />
      </div>

      {/* Tasks Table / Grid Skeleton */}
      <TableSkeleton rows={8} cols={4} />
    </div>
  );
}
