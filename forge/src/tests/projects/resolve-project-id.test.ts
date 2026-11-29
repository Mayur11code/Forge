jest.mock("server-only", () => ({}));

const mockFindFirst = jest.fn();
const mockFindMany = jest.fn();

jest.mock("@/lib/prisma/extended", () => ({
  prisma: {
    project: {
      findFirst: (...args: unknown[]) => mockFindFirst(...args),
      findMany: (...args: unknown[]) => mockFindMany(...args),
    },
  },
}));

import { resolveProjectIdByNameOrId } from "@/lib/tasks/projects";

describe("resolveProjectIdByNameOrId", () => {
  const orgId = "org_target_123";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns null for empty, null, or undefined input", async () => {
    expect(await resolveProjectIdByNameOrId(orgId, null)).toBeNull();
    expect(await resolveProjectIdByNameOrId(orgId, undefined)).toBeNull();
    expect(await resolveProjectIdByNameOrId(orgId, "")).toBeNull();
    expect(await resolveProjectIdByNameOrId(orgId, "   ")).toBeNull();
  });

  it("resolves direct project ID if it belongs to orgId", async () => {
    mockFindFirst.mockResolvedValueOnce({ id: "proj_cuid_abc" });

    const result = await resolveProjectIdByNameOrId(orgId, "proj_cuid_abc");
    expect(result).toBe("proj_cuid_abc");
    expect(mockFindFirst).toHaveBeenCalledWith({
      where: {
        id: "proj_cuid_abc",
        orgId,
      },
      select: { id: true },
    });
  });

  it("resolves project by exact name (case-insensitive) if ID lookup misses", async () => {
    // 1. Direct ID lookup returns null
    mockFindFirst.mockResolvedValueOnce(null);
    // 2. Exact name lookup in resolveProjectNameInOrg returns project
    mockFindFirst.mockResolvedValueOnce({
      id: "proj_exact_123",
      name: "Marketing Automation",
      description: null,
      createdAt: new Date(),
      archivedAt: null,
      _count: { tasks: 2 },
    });

    const result = await resolveProjectIdByNameOrId(orgId, "marketing automation");
    expect(result).toBe("proj_exact_123");
  });

  it("resolves project by candidate object with id or name", async () => {
    mockFindFirst.mockResolvedValueOnce({ id: "proj_from_obj" });

    const result = await resolveProjectIdByNameOrId(orgId, { id: "proj_from_obj" });
    expect(result).toBe("proj_from_obj");
  });

  it("falls back to the sole project in the organization if only 1 exists", async () => {
    // 1. Direct ID lookup returns null
    mockFindFirst.mockResolvedValueOnce(null);
    // 2. Exact name lookup returns null
    mockFindFirst.mockResolvedValueOnce(null);
    // 3. Search substring returns empty
    mockFindMany.mockResolvedValueOnce([]);
    // 4. listProjectsInOrg returns single project
    mockFindMany.mockResolvedValueOnce([
      {
        id: "proj_sole_project",
        name: "Default Project",
        description: null,
        createdAt: new Date(),
        archivedAt: null,
        _count: { tasks: 0 },
      },
    ]);

    const result = await resolveProjectIdByNameOrId(orgId, "Something else");
    expect(result).toBe("proj_sole_project");
  });

  it("returns null when no matching project found and multiple projects exist", async () => {
    // 1. Direct ID lookup returns null
    mockFindFirst.mockResolvedValueOnce(null);
    // 2. Exact name lookup returns null
    mockFindFirst.mockResolvedValueOnce(null);
    // 3. Search substring returns empty
    mockFindMany.mockResolvedValueOnce([]);
    // 4. listProjectsInOrg returns multiple projects
    mockFindMany.mockResolvedValueOnce([
      {
        id: "proj_1",
        name: "Project 1",
        description: null,
        createdAt: new Date(),
        archivedAt: null,
        _count: { tasks: 0 },
      },
      {
        id: "proj_2",
        name: "Project 2",
        description: null,
        createdAt: new Date(),
        archivedAt: null,
        _count: { tasks: 0 },
      },
    ]);

    const result = await resolveProjectIdByNameOrId(orgId, "Unknown Project");
    expect(result).toBeNull();
  });
});
