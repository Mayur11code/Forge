// src/app/org/[orgId]/error.tsx
"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw, ArrowLeft } from "lucide-react";

export default function OrgErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log error cleanly for client diagnostics without exposing secrets
    console.error("[ORGANIZATION_VIEW_ERROR]:", error.message);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-rose-500/20 bg-zinc-950/80 backdrop-blur-xl p-8 text-center space-y-6 shadow-2xl shadow-rose-950/10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-400">
          <AlertTriangle size={26} />
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-mono font-bold text-zinc-100">
            Workspace Error Encountered
          </h2>
          <p className="text-xs font-mono text-zinc-400 leading-relaxed">
            An unexpected error occurred while loading this workspace view. No data was corrupted.
          </p>
        </div>

        {error.digest && (
          <div className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px] font-mono text-zinc-500">
            Error Reference: <span className="text-zinc-400">{error.digest}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-mono font-bold tracking-wider transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 shadow-lg shadow-white/10"
          >
            <RotateCcw size={14} />
            <span>Try Again</span>
          </button>

          <Link
            href="/select-org"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-300 text-xs font-mono font-semibold transition-colors"
          >
            <ArrowLeft size={14} />
            <span>Switch Workspace</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
