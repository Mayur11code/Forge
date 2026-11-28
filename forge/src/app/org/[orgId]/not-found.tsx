// src/app/org/[orgId]/not-found.tsx
import React from "react";
import Link from "next/link";
import { ShieldAlert, ArrowLeft, Home } from "lucide-react";

export default function OrgNotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800/80 bg-zinc-950/80 backdrop-blur-xl p-8 text-center space-y-6 shadow-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-900 border border-zinc-800 text-zinc-400">
          <ShieldAlert size={26} className="text-zinc-300" />
        </div>

        <div className="space-y-2">
          <span className="text-[11px] font-mono text-zinc-500 uppercase tracking-widest block">
            404 · Resource Not Found
          </span>
          <h2 className="text-xl font-mono font-bold text-zinc-100">
            Workspace Resource Unavailable
          </h2>
          <p className="text-xs font-mono text-zinc-400 leading-relaxed">
            The requested organization, project, task, or workflow does not exist or you do not have permission to view it.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/select-org"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-mono font-bold tracking-wider transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 shadow-lg shadow-white/10"
          >
            <ArrowLeft size={14} />
            <span>Select Workspace</span>
          </Link>

          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-300 text-xs font-mono font-semibold transition-colors"
          >
            <Home size={14} />
            <span>Return Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
