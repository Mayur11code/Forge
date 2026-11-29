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
    <div className="space-y-8 max-w-5xl pb-16 animate-in fade-in duration-300">
      {/* Top Header & Context Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 mb-1.5 uppercase tracking-wider">
            <span>[ SYSTEM SETTINGS ]</span>
            <span>·</span>
            <span className="text-zinc-400 font-semibold">{organization.name}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-light tracking-tight text-zinc-100">
            Organization & Security Settings
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400 font-light">
            Configure tenant branding, tenant-level isolation, and cryptographic AI provider keys.
          </p>
        </div>

        {/* Quick Context Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/[0.08] bg-zinc-900/60 font-mono text-xs">
            <span className="text-zinc-500">Plan:</span>
            <span className="text-zinc-200 font-semibold">{isPaidPlan ? "PRO SUBSCRIPTION" : "FREE TIER"}</span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-white/[0.08] bg-zinc-900/60 font-mono text-xs">
            <Key className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-zinc-300 font-medium">{activeKeyCount}/2 Keys</span>
          </div>

          <Link
            href={`/org/${orgId}/members`}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 hover:border-zinc-700 bg-zinc-900/40 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 font-mono text-xs transition-colors"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Members</span>
          </Link>
        </div>
      </div>

      {/* Main Settings Sections */}
      <div className="space-y-8">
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
