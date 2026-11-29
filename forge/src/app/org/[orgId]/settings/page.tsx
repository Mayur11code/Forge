import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import OrgSettingsForm from "@/features/organizations/components/org-settings-form";
import ApiKeyManagementCard from "@/features/organizations/components/ApiKeyManagementCard";
import { listOrganizationCredentials } from "@/lib/security/vault";
import { db } from "@/lib/prisma/db";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Shield, Key, Users, History, Sparkles, Building } from "lucide-react";

export default async function SettingsPage({
  params,
}: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;

  // 1. Authenticate user and verify organization access
  const access = await getOrgAccess(orgId);
  if (!access) notFound();
  const { organization, membership } = access;

  // 2. Fetch subscription status and safe credentials metadata
  const [orgRecord, initialKeys] = await Promise.all([
    db.organization.findUnique({
      where: { id: organization.id },
      select: { planId: true, subscriptionStatus: true },
    }),
    listOrganizationCredentials(organization.id),
  ]);

  const activeKeyCount = initialKeys.filter((k) => k.status === "ACTIVE").length;
  const isPaidPlan = orgRecord?.subscriptionStatus === "active" && Boolean(orgRecord?.planId);

  return (
    <div className="space-y-10 max-w-5xl pb-20 animate-in fade-in duration-300">
      {/* Top Header & Context Banner - CAS Nostalgic Minimalist Framing */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 border-b border-white/[0.06] pb-8">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-500 mb-2 uppercase tracking-[0.25em]">
            <span>[ TENANT ARCHITECTURE ]</span>
            <span>·</span>
            <span className="text-zinc-300 font-medium">{organization.name}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-light tracking-tight text-white">
            Workspace & Credential Vault
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400 font-light leading-relaxed max-w-2xl">
            Configure tenant branding, tenant-level isolation, and cryptographic AI provider keys.
          </p>
        </div>

        {/* Quick Context Chips */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-white/[0.08] bg-zinc-900/50 backdrop-blur-md font-mono text-xs">
            <span className="text-zinc-500">Plan:</span>
            <span className="text-zinc-200 font-medium tracking-wide">{isPaidPlan ? "PRO SUBSCRIPTION" : "FREE TIER"}</span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-white/[0.08] bg-zinc-900/50 backdrop-blur-md font-mono text-xs">
            <Key className="w-3.5 h-3.5 text-zinc-300" />
            <span className="text-zinc-300 font-medium">{activeKeyCount}/2 Keys</span>
          </div>

          <Link
            href={`/org/${orgId}/members`}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/[0.08] hover:border-white/[0.16] bg-zinc-900/40 hover:bg-zinc-800/60 text-zinc-400 hover:text-zinc-100 font-mono text-xs transition-all"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Members</span>
          </Link>
        </div>
      </div>

      {/* Main Settings Sections */}
      <div className="space-y-10">
        {/* Section 1: Brand & Identity */}
        <section className="space-y-3">
          <OrgSettingsForm
            orgId={organization.id}
            initialName={organization.name}
            role={membership.role}
            orgSlug={orgId}
            initialLogo={organization.logo}
          />
        </section>

        {/* Section 2: Cryptographic AI Credential Vault */}
        <section className="space-y-3">
          <ApiKeyManagementCard
            orgId={organization.id}
            orgSlug={orgId}
            role={membership.role}
            initialKeys={initialKeys}
          />
        </section>
      </div>
    </div>
  );
}
