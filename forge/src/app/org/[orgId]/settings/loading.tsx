// src/app/org/[orgId]/settings/loading.tsx
import { PageHeaderSkeleton, Skeleton } from "@/components/ui/Skeletons";

export default function SettingsLoading() {
  return (
    <div className="space-y-6 max-w-4xl animate-in fade-in duration-200">
      <PageHeaderSkeleton hasButton={false} />

      {/* Org Settings Form Card Skeleton */}
      <div className="rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-6 space-y-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-9 w-28 rounded-lg" />
      </div>

      {/* BYOK Card Skeleton */}
      <div className="rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-6 space-y-4">
        <Skeleton className="h-5 w-52" />
        <Skeleton className="h-4 w-72" />
        <div className="space-y-3 pt-2">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
