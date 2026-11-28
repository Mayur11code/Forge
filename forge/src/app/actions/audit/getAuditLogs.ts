// src/app/actions/audit/getAuditLogs.ts
"use server";

import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import {
  getOrganizationAuditLogs,
  type GetAuditLogsParams,
  type GetAuditLogsResult,
} from "@/lib/audit/service";

/**
 * Server action to fetch tenant-isolated audit logs.
 * Enforces session authentication and organization membership server-side.
 */
export async function getAuditLogsAction(
  params: GetAuditLogsParams
): Promise<GetAuditLogsResult> {
  const { orgId } = params;
  if (!orgId) {
    throw new Error("Missing orgId parameter.");
  }

  const access = await getOrgAccess(orgId);
  if (!access) {
    throw new Error("Unauthorized: Session is not a member of this organization.");
  }

  // Always scope queries to the verified organization ID from getOrgAccess
  return await getOrganizationAuditLogs({
    ...params,
    orgId: access.organization.id,
  });
}
