// src/features/organizations/components/dashboard/StatsSkeleton.tsx
import React from "react";
import { Skeleton } from "@/components/ui/Skeletons";

export default function StatsSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Featured Skeleton (5 cols) */}
      <div className="lg:col-span-5 border border-white/[0.08] bg-[#0c0c12]/80 p-6 space-y-5">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-12 w-32" />
        </div>
        <Skeleton className="h-12 w-full" />
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
        <div className="pt-4 border-t border-white/[0.06] flex justify-between">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-3 w-4" />
        </div>
      </div>

      {/* 3-card Cluster (7 cols) */}
      <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-5">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="border border-white/[0.08] bg-[#0c0c12]/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-12" />
            </div>
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-8 w-full" />
            <div className="pt-3 border-t border-white/[0.06] flex justify-between">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
