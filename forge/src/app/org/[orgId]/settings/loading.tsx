// src/app/org/[orgId]/settings/loading.tsx
import { PageHeaderSkeleton, Skeleton } from "@/components/ui/Skeletons";

export default function SettingsLoading() {
  return (
    <div className="space-y-8 max-w-5xl animate-in fade-in duration-200">
      <PageHeaderSkeleton hasButton={false} />

      {/* Org Settings Form Card Skeleton */}
      <div className="rounded-xl border border-white/[0.08] bg-zinc-950/70 p-6 space-y-4">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-28 rounded-lg" />
      </div>

      {/* BYOK Card Skeleton */}
      <div className="rounded-xl border border-white/[0.08] bg-zinc-950/70 p-6 space-y-4">
        <Skeleton className="h-5 w-64" />
        <Skeleton className="h-4 w-80" />
        <div className="space-y-3 pt-2">
          <Skeleton className="h-16 w-full rounded-lg" />
          <Skeleton className="h-16 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}
