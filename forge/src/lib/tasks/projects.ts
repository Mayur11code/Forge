// src/lib/tasks/projects.ts
//
// Worker-safe, org-scoped project reads.
//
// The agent needs a way to turn something a human can say ("the Marketing
// project") into a trusted `projectId`. Gemini cannot reliably invent a CUID,
// so we resolve names here, always inside a trusted org boundary.
//
// Security contract:
// - `orgId` is TRUSTED and supplied by the caller (persisted AgentSession).
//   It is never taken from LLM input.
// - No function here accepts an orgId from the model.

import { prisma } from "@/lib/prisma/extended";
import type { Prisma } from "@prisma/client";

export type ProjectSummary = {
  id: string;
  name: string;
  description: string | null;
  createdAt: Date;
  archivedAt?: Date | null;
  taskCount: number;
};

const projectSummarySelect = {
  id: true,
  name: true,
  description: true,
  createdAt: true,
  archivedAt: true,
  _count: { select: { tasks: true } },
} satisfies Prisma.ProjectSelect;

type ProjectRow = Prisma.ProjectGetPayload<{
  select: typeof projectSummarySelect;
}>;

function toSummary(row: ProjectRow): ProjectSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    createdAt: row.createdAt,
    archivedAt: row.archivedAt,
    taskCount: row._count.tasks,
  };
}

export type ListProjectsOptions = {
  take?: number;
  includeArchived?: boolean;
};

/**
 * List every project inside a trusted org. Newest first.
 * By default filters out archived projects.
 */
export async function listProjectsInOrg(
  orgId: string,
  { take = 50, includeArchived = false }: ListProjectsOptions = {},
): Promise<ProjectSummary[]> {
  const rows = await prisma.project.findMany({
    where: {
      orgId,
      ...(includeArchived ? {} : { archivedAt: null }),
    },
    select: projectSummarySelect,
    orderBy: { createdAt: "desc" },
    take,
  });

  return rows.map(toSummary);
}

/**
 * Substring search over project name/description inside a trusted org.
 */
export async function searchProjectsInOrg(
  orgId: string,
  query: string,
  { take = 10, includeArchived = false }: ListProjectsOptions = {},
): Promise<ProjectSummary[]> {
  const trimmed = query.trim();

  if (!trimmed) {
    return listProjectsInOrg(orgId, { take, includeArchived });
  }

  const rows = await prisma.project.findMany({
    where: {
      orgId,
      ...(includeArchived ? {} : { archivedAt: null }),
      OR: [
        { name: { contains: trimmed, mode: "insensitive" } },
        { description: { contains: trimmed, mode: "insensitive" } },
      ],
    },
    select: projectSummarySelect,
    orderBy: { name: "asc" },
    take,
  });

  return rows.map(toSummary);
}

export type ResolveProjectResult =
  | { kind: "FOUND"; project: ProjectSummary }
  | { kind: "NOT_FOUND" }
  | { kind: "AMBIGUOUS"; candidates: ProjectSummary[] };

/**
 * Resolve a human-supplied project name to a trusted project inside the org.
 *
 * Resolution order:
 *  1. case-insensitive EXACT name match. `Project` has `@@unique([name, orgId])`
 *     so an exact match is unambiguous.
 *  2. case-insensitive SUBSTRING match. Only accepted when it yields exactly
 *     one candidate, otherwise reported as AMBIGUOUS so the caller can ask the
 *     user to disambiguate.
 *
 * Never returns a project from another org.
 */
export async function resolveProjectNameInOrg(
  orgId: string,
  projectName: string,
): Promise<ResolveProjectResult> {
  const name = projectName.trim();

  if (!name) {
    return { kind: "NOT_FOUND" };
  }

  const exact = await prisma.project.findFirst({
    where: {
      orgId,
      name: { equals: name, mode: "insensitive" },
    },
    select: projectSummarySelect,
  });

  if (exact) {
    return { kind: "FOUND", project: toSummary(exact) };
  }

  const candidates = await searchProjectsInOrg(orgId, name, { take: 5 });

  if (candidates.length === 1) {
    return { kind: "FOUND", project: candidates[0]! };
  }

  if (candidates.length === 0) {
    return { kind: "NOT_FOUND" };
  }

  return { kind: "AMBIGUOUS", candidates };
}

/**
 * Helper to resolve a project name, database id, or candidate value to a real database Project ID.
 * Strictly scoped to orgId.
 *
 * Handles:
 * 1. String or object input ({ id?: string, name?: string }).
 * 2. If the input is already a valid project ID in this org, returns it.
 * 3. Case-insensitive exact name match.
 * 4. Case-insensitive substring match.
 * 5. Single-project fallback in org when the org only has 1 project.
 */
export async function resolveProjectIdByNameOrId(
  orgId: string,
  identifierOrName: unknown,
): Promise<string | null> {
  if (!identifierOrName) return null;

  let raw = "";
  if (typeof identifierOrName === "string") {
    raw = identifierOrName.trim();
  } else if (typeof identifierOrName === "object" && identifierOrName !== null) {
    if ("id" in identifierOrName && typeof (identifierOrName as { id: unknown }).id === "string") {
      raw = (identifierOrName as { id: string }).id.trim();
    } else if ("name" in identifierOrName && typeof (identifierOrName as { name: unknown }).name === "string") {
      raw = (identifierOrName as { name: string }).name.trim();
    }
  }

  if (!raw) return null;

  // 1. Direct ID lookup in this org
  const byId = await prisma.project.findFirst({
    where: {
      id: raw,
      orgId,
    },
    select: { id: true },
  });
  if (byId) return byId.id;

  // 2. Name resolution in this org
  const resolved = await resolveProjectNameInOrg(orgId, raw);
  if (resolved.kind === "FOUND") {
    return resolved.project.id;
  }

  // 3. If there is only 1 project in the organization, fallback to it
  const allProjects = await listProjectsInOrg(orgId, { take: 2 });
  if (allProjects.length === 1) {
    return allProjects[0].id;
  }

  return null;
}
