// src/app/org/[orgId]/members/page.tsx
import React from "react";
import { notFound } from "next/navigation";
import { db } from "@/lib/prisma/db";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import { MembersTable, MemberItem } from "@/features/organizations/components/invitation/members-table";
import InviteMemberModal from "@/features/organizations/components/invitation/InviteMemberModal";

export default async function MembersPage({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;

  // 1. Authenticate and Authorize
  const access = await getOrgAccess(orgId);
  if (!access) {
    notFound();
  }

  // 2. Fetch actual memberships strictly scoped to the authorized organization
  const memberships = await db.membership.findMany({
    where: {
      orgId: access.organization.id,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
        },
      },
    },
    orderBy: [
      { role: "asc" },
      { createdAt: "asc" },
    ],
  });

  // 3. Transform to Member shape for client table
  const members: MemberItem[] = memberships.map((m) => {
    const userName = m.user?.name?.trim() || m.user?.email?.split("@")[0] || "Unknown User";
    const userHandle = m.user?.email ? `@${m.user.email.split("@")[0]}` : "@unknown";
    const roleFormatted = m.role.charAt(0).toUpperCase() + m.role.slice(1).toLowerCase();

    return {
      id: m.id,
      userId: m.user?.id,
      name: userName,
      handle: userHandle,
      role: roleFormatted,
      roleFormatted,
      status: "active",
      lastActive: "Active",
    };
  });

  const canInvite = access.membership.role === "ADMIN";

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Team Members
            </h1>
            <span className="text-xs font-medium text-zinc-400 bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded-md">
              {members.length} {members.length === 1 ? "seat" : "seats"}
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Manage access, roles, and status for{" "}
            <span className="text-zinc-200 font-medium">{access.organization.name}</span>.
          </p>
        </div>

        {canInvite && (
          <div className="shrink-0">
            <InviteMemberModal orgSlug={orgId} />
          </div>
        )}
      </div>

      {/* Members Table */}
      <MembersTable
        initialMembers={members}
        orgSlug={orgId}
        currentUserRole={access.membership.role}
        currentUserId={access.userId}
      />
    </div>
  );
}
