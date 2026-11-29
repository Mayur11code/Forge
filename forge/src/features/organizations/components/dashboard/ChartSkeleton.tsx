// src/features/organizations/components/dashboard/ChartSkeleton.tsx
import React from "react";
import { Skeleton } from "@/components/ui/Skeletons";

export default function ChartSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 border border-white/[0.08] bg-[#0c0c12]/80 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.06]">
          <div className="space-y-1">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-56" />
          </div>
          <Skeleton className="h-6 w-20" />
        </div>
        <Skeleton className="h-52 w-full" />
        <div className="space-y-2 pt-4 border-t border-white/[0.06]">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-2 w-full" />
        </div>
      </div>

      <div className="lg:col-span-5 border border-white/[0.08] bg-[#0c0c12]/80 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.06]">
          <div className="space-y-1">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-48" />
          </div>
          <Skeleton className="h-6 w-16" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
        <Skeleton className="h-24" />
      </div>
    </div>
  );
}
