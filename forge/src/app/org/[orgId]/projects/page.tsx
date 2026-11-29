// src/app/org/[orgId]/projects/page.tsx
import { db } from "@/lib/prisma/db";
import ProjectsMetaRefresh from "@/features/organizations/components/projects/projects-meta-refresh";
import { getOrgAccess } from "@/features/organizations/getOrgAccess";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProjectSettingsModal from "@/features/projects/components/ProjectSettingsModal";
import { Folder, Plus, ArrowRight } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

export default async function ProjectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgId: string }>;
  searchParams?: Promise<{ view?: string }>;
}) {
  const { orgId } = await params;
  const resolvedSearchParams = await searchParams;
  const view = resolvedSearchParams?.view === "archived" ? "archived" : "active";
  const isArchivedView = view === "archived";

  // 1. Auth + org check
  const access = await getOrgAccess(orgId);
  if (!access) notFound();

  // 2. Fetch projects scoped to this organization
  const projects = await db.project.findMany({
    where: {
      orgId: access.organization.id,
      archivedAt: isArchivedView ? { not: null } : null,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  const initialMeta = {
    latestCreatedAt: projects[0]?.createdAt
      ? projects[0].createdAt.toISOString()
      : null,
    totalCount: projects.length,
  };

  const canManageProjects =
    access.membership.role === "ADMIN" || access.membership.role === "MANAGER";

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Projects
            </h1>
            <span className="text-xs font-medium text-zinc-400 bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded-md">
              {projects.length} {projects.length === 1 ? "project" : "projects"}
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Workspaces, task pipelines, and collaboration across{" "}
            <span className="text-zinc-200 font-medium">{access.organization.name}</span>.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <ProjectsMetaRefresh orgSlug={orgId} initialMeta={initialMeta} />

          {canManageProjects && (
            <Link
              href={`/org/${orgId}/projects/new`}
              scroll={false}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white font-mono text-xs font-semibold px-4 py-2 transition-all shadow-[0_0_20px_rgba(99,102,241,0.35)] shrink-0"
            >
              <Plus size={14} />
              <span>New Project</span>
            </Link>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2">
        <Link
          href={`/org/${orgId}/projects`}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
            !isArchivedView
              ? "bg-zinc-800 text-white shadow-sm"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Active Projects ({isArchivedView ? "—" : projects.length})
        </Link>

        <Link
          href={`/org/${orgId}/projects?view=archived`}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
            isArchivedView
              ? "bg-zinc-800 text-white shadow-sm"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Archived Projects
        </Link>
      </div>

      {/* Projects Grid */}
      {projects.length === 0 ? (
        <EmptyState
          icon={Folder}
          title={isArchivedView ? "No archived projects" : "No projects created yet"}
          description={
            isArchivedView
              ? "Archived projects will appear here."
              : "Initialize your organization's first project workspace."
          }
          action={
            !isArchivedView && canManageProjects
              ? {
                  label: "Create First Project",
                  href: `/org/${orgId}/projects/new`,
                }
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((project) => (
            <div
              key={project.id}
              className="group rounded-xl border border-white/[0.08] bg-[#0c0c12]/80 p-5 hover:border-white/[0.18] hover:bg-[#111118] transition-all flex flex-col justify-between shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 group-hover:text-zinc-200 transition-colors">
                    <Folder size={15} />
                  </div>
                  {project.archivedAt && (
                    <span className="text-[10px] font-medium uppercase px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                      Archived
                    </span>
                  )}
                </div>

                <h2 className="text-sm font-semibold text-zinc-100 group-hover:text-white transition-colors truncate">
                  {project.name}
                </h2>

                <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed mt-1.5 mb-4">
                  {project.description || "No description provided."}
                </p>
              </div>

              <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs">
                <Link
                  href={`/org/${orgId}/projects/${project.id}`}
                  className="text-zinc-400 hover:text-white flex items-center gap-1 font-medium transition-colors"
                >
                  <span>View tasks</span>
                  <ArrowRight size={12} />
                </Link>

                {canManageProjects && (
                  <ProjectSettingsModal
                    orgSlug={orgId}
                    project={project}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
