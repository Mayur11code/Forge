// src/app/org/[orgId]/dashboard/page.tsx

import React, { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";

import StatsSection from "@/features/organizations/components/dashboard/StatsSection";
import PrioritySection from "@/features/organizations/components/dashboard/PrioritySection";
import RecentActivitySection from "@/features/organizations/components/dashboard/RecentActivitySection";

import StatsSkeleton from "@/features/organizations/components/dashboard/StatsSkeleton";
import ChartSkeleton from "@/features/organizations/components/dashboard/ChartSkeleton";
import RecentSkeleton from "@/features/organizations/components/dashboard/RecentSkeleton";

import { ArrowRight } from "lucide-react";

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;

  const access = await getOrgAccess(orgId);
  if (!access) notFound();

  const orgName = access.organization.name;

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-16 relative">
      {/* Subtle Atmospheric Ambient Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -left-12 -right-12 h-96 bg-[radial-gradient(800px_circle_at_50%_0%,rgba(67,56,202,0.06),transparent_70%)] z-0"
      />

      {/* 1. Page Header */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Overview
            </h1>
            <span className="inline-flex items-center gap-2 px-2.5 py-0.5 text-[10px] font-mono tracking-widest uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span className="w-1.5 h-1.5 bg-emerald-400 animate-pulse" />
              Live Substrate
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Analytics, active orchestrations, and operational metrics for{" "}
            <span className="text-zinc-200 font-medium">{orgName}</span>.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href={`/org/${orgId}/workflows/new`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 px-3.5 py-1.5 text-xs font-mono font-semibold uppercase tracking-wider text-white transition-all shadow-[0_0_20px_rgba(99,102,241,0.35)]"
          >
            <span>+ New Workflow</span>
          </Link>

          <Link
            href={`/org/${orgId}/tasks`}
            className="inline-flex items-center rounded-lg border border-white/[0.1] bg-[#0c0c12] px-3.5 py-1.5 text-xs font-mono tracking-wider uppercase text-zinc-300 hover:border-white/30 hover:text-white transition-colors"
          >
            <span>Tasks</span>
          </Link>

          <Link
            href={`/org/${orgId}/ai`}
            className="inline-flex items-center border border-white/[0.1] bg-[#0c0c12] px-3.5 py-1.5 text-xs font-mono tracking-wider uppercase text-zinc-300 hover:border-white/30 hover:text-white transition-colors"
          >
            <span>AI Assistant</span>
          </Link>

          <Link
            href={`/org/${orgId}/audit`}
            className="inline-flex items-center border border-white/[0.1] bg-[#0c0c12] px-3.5 py-1.5 text-xs font-mono tracking-wider uppercase text-zinc-300 hover:border-white/30 hover:text-white transition-colors"
          >
            <span>Audit Log</span>
          </Link>
        </div>
      </div>

      {/* 2. Key Metrics (Asymmetric 12-col Layout) */}
      <div className="relative z-10">
        <Suspense fallback={<StatsSkeleton />}>
          <StatsSection orgSlug={orgId} />
        </Suspense>
      </div>

      {/* 3. Priority & Execution Performance */}
      <div className="relative z-10">
        <Suspense fallback={<ChartSkeleton />}>
          <PrioritySection orgSlug={orgId} />
        </Suspense>
      </div>

      {/* 4. Recent Streams */}
      <div className="relative z-10">
        <Suspense fallback={<RecentSkeleton />}>
          <RecentActivitySection orgSlug={orgId} />
        </Suspense>
      </div>

      {/* 5. Navigation Hubs */}
      <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
        <Link
          href={`/org/${orgId}/workflows`}
          className="group border border-white/[0.08] bg-[#09090d] p-5 hover:border-white/20 hover:bg-[#0e0e14] transition-all"
        >
          <div className="flex items-center justify-between mb-3 text-[10px] font-mono text-zinc-500">
            <span>01 // ORCHESTRATION</span>
            <ArrowRight size={12} className="group-hover:translate-x-1 group-hover:text-white transition-all" />
          </div>
          <div className="text-xs font-semibold tracking-wide text-zinc-200 group-hover:text-white">
            DAG Workflows
          </div>
          <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
            Visual orchestrations, triggers, and automated rollbacks
          </p>
        </Link>

        <Link
          href={`/org/${orgId}/tasks`}
          className="group border border-white/[0.08] bg-[#09090d] p-5 hover:border-white/20 hover:bg-[#0e0e14] transition-all"
        >
          <div className="flex items-center justify-between mb-3 text-[10px] font-mono text-zinc-500">
            <span>02 // PIPELINES</span>
            <ArrowRight size={12} className="group-hover:translate-x-1 group-hover:text-white transition-all" />
          </div>
          <div className="text-xs font-semibold tracking-wide text-zinc-200 group-hover:text-white">
            Tasks Kanban
          </div>
          <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
            Multi-tenant task matrix, priority triage, and assignments
          </p>
        </Link>

        <Link
          href={`/org/${orgId}/ai`}
          className="group border border-white/[0.08] bg-[#09090d] p-5 hover:border-white/20 hover:bg-[#0e0e14] transition-all"
        >
          <div className="flex items-center justify-between mb-3 text-[10px] font-mono text-zinc-500">
            <span>03 // INTELLIGENCE</span>
            <ArrowRight size={12} className="group-hover:translate-x-1 group-hover:text-white transition-all" />
          </div>
          <div className="text-xs font-semibold tracking-wide text-zinc-200 group-hover:text-white">
            AI Assistant
          </div>
          <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
            Deterministic tool proposal gates and vector memory
          </p>
        </Link>

        <Link
          href={`/org/${orgId}/audit`}
          className="group border border-white/[0.08] bg-[#09090d] p-5 hover:border-white/20 hover:bg-[#0e0e14] transition-all"
        >
          <div className="flex items-center justify-between mb-3 text-[10px] font-mono text-zinc-500">
            <span>04 // COMPLIANCE</span>
            <ArrowRight size={12} className="group-hover:translate-x-1 group-hover:text-white transition-all" />
          </div>
          <div className="text-xs font-semibold tracking-wide text-zinc-200 group-hover:text-white">
            Security & Audit
          </div>
          <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
            Tamper-resistant audit trails and execution histories
          </p>
        </Link>
      </div>
    </div>
  );
}
