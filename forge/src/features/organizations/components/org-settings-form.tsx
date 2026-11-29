"use client";

import { useState, useTransition } from "react";
import { updateOrgName } from "@/app/actions/settings/updateOrg";
import { UploadButton } from "@uploadthing/react";
import type { UploadRouter } from "@/app/api/uploadthing/core";
import { Loader2, ShieldAlert, UploadCloud, Building2, Check, Copy, Hash } from "lucide-react";
import { toast } from "sonner";

interface OrgSettingsFormProps {
  orgId: string;
  initialName: string;
  role: "ADMIN" | "MEMBER" | "MANAGER";
  initialLogo: string | null;
  orgSlug: string;
}

export default function OrgSettingsForm({
  orgId,
  initialName,
  role,
  initialLogo,
  orgSlug,
}: OrgSettingsFormProps) {
  const [name, setName] = useState(initialName);
  const [isPending, startTransition] = useTransition();
  const [logo, setLogo] = useState<string | null>(initialLogo);
  const [copiedSlug, setCopiedSlug] = useState(false);

  const isAdmin = role === "ADMIN";
  const isDisabled = !isAdmin || isPending;

  const handleCopySlug = () => {
    navigator.clipboard.writeText(orgId);
    setCopiedSlug(true);
    toast.success("Workspace ID copied to clipboard");
    setTimeout(() => setCopiedSlug(false), 2000);
  };

  return (
    <div className="w-full max-w-4xl overflow-hidden rounded-xl border border-white/[0.08] bg-zinc-950/70 backdrop-blur-xl shadow-2xl">
      {/* Header */}
      <div className="border-b border-white/[0.08] bg-zinc-900/40 p-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-900 border border-white/[0.08] text-zinc-200">
            <Building2 className="h-5 w-5 text-cyan-400" />
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">
              Workspace Identity & Branding
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Manage public workspace naming, visual assets, and permanent tenant identification.
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2">
          <span className="font-mono text-[11px] text-zinc-500 uppercase tracking-wider">
            Role:
          </span>
          <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold ${
            isAdmin ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20" : "bg-zinc-800 text-zinc-400 border border-zinc-700"
          }`}>
            {role}
          </span>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            try {
              await updateOrgName(orgId, name, logo);
              toast.success("Workspace profile updated successfully.");
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Failed to update workspace name.");
            }
          });
        }}
        className="divide-y divide-white/[0.06]"
      >
        {/* Workspace Display Name */}
        <div className="grid gap-6 p-6 sm:grid-cols-3 items-start">
          <div>
            <label htmlFor="org-name" className="text-xs font-semibold text-zinc-200 uppercase tracking-wider font-mono">
              Display Name
            </label>
            <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
              The primary workspace identifier visible across navigation, audit logs, and member notifications.
            </p>
          </div>
          <div className="sm:col-span-2">
            <input
              id="org-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isDisabled}
              maxLength={50}
              placeholder="e.g. Acme Systems & Co."
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900/60 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500
                         focus:border-cyan-500/70 focus:outline-none focus:ring-1 focus:ring-cyan-500/30 transition-all
                         disabled:cursor-not-allowed disabled:bg-zinc-900/30 disabled:text-zinc-600 font-sans"
            />
          </div>
        </div>

        {/* Permanent Workspace Identifier (Read-Only) */}
        <div className="grid gap-6 p-6 sm:grid-cols-3 items-start">
          <div>
            <span className="text-xs font-semibold text-zinc-200 uppercase tracking-wider font-mono flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5 text-zinc-400" />
              <span>Workspace ID</span>
            </span>
            <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
              Immutable tenant UUID used for API calls, webhook routing, and multi-tenant isolation.
            </p>
          </div>
          <div className="sm:col-span-2 flex items-center gap-2">
            <div className="flex-1 font-mono text-xs text-zinc-300 bg-zinc-900/40 border border-zinc-800/80 px-3.5 py-2.5 rounded-lg select-all truncate">
              {orgId}
            </div>
            <button
              type="button"
              onClick={handleCopySlug}
              className="flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-300 hover:text-white font-mono text-xs transition-colors shrink-0"
              title="Copy workspace ID"
            >
              {copiedSlug ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSlug ? "Copied" : "Copy"}</span>
            </button>
          </div>
        </div>

        {/* Workspace Brand Logo */}
        <div className="grid gap-6 p-6 sm:grid-cols-3 items-start">
          <div>
            <label className="text-xs font-semibold text-zinc-200 uppercase tracking-wider font-mono">
              Workspace Logo
            </label>
            <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
              Brand avatar presented in organization dropdowns, emails, and shared dashboards.
            </p>
          </div>
          <div className="sm:col-span-2 flex items-center gap-6">
            <div className="relative group shrink-0">
              {logo ? (
                <div className="relative">
                  <img
                    src={logo}
                    alt="Org Logo"
                    className="h-20 w-20 rounded-xl border border-white/[0.12] object-cover shadow-md bg-zinc-900"
                  />
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setLogo(null)}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 flex items-center justify-center text-[10px] transition-colors"
                      title="Remove logo"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-xl border-2 border-dashed border-zinc-800 bg-zinc-900/40 text-zinc-500">
                  <UploadCloud className="h-6 w-6 text-zinc-500" />
                </div>
              )}
            </div>

            <div className="flex-1 space-y-1.5">
              {isAdmin ? (
                <UploadButton<UploadRouter, "orgLogo">
                  endpoint="orgLogo"
                  input={{ orgSlug }}
                  appearance={{
                    button: "ut-ready:bg-zinc-800 hover:ut-ready:bg-zinc-700 ut-uploading:cursor-not-allowed rounded-lg border border-zinc-700 px-4 py-2 text-xs font-medium text-zinc-200 transition-all",
                    allowedContent: "text-zinc-500 text-[10px] uppercase font-mono tracking-wider",
                  }}
                  onClientUploadComplete={(res) => {
                    if (!res?.[0]) return;
                    setLogo(res[0].url);
                    toast.success("Logo uploaded successfully. Click Save to persist.");
                  }}
                  onUploadError={(error: Error) => {
                    toast.error(`Upload failed: ${error.message}`);
                  }}
                />
              ) : (
                <p className="text-xs text-zinc-600 italic">Only administrators can modify the workspace logo.</p>
              )}
              <p className="text-[11px] text-zinc-500">Supports PNG, JPG, or SVG up to 4MB.</p>
            </div>
          </div>
        </div>

        {/* Footer & Actions */}
        <div className="bg-zinc-900/30 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          {!isAdmin ? (
            <div className="flex items-center gap-2 text-amber-300 bg-amber-950/30 px-3 py-1.5 rounded-lg border border-amber-500/20 text-xs">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Read-only permissions: You must be an organization admin to save changes.</span>
            </div>
          ) : (
            <div className="text-xs text-zinc-500 font-mono">
              Changes reflect immediately across all active tenant sessions.
            </div>
          )}

          <button
            type="submit"
            disabled={isDisabled}
            className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-mono px-6 py-2.5 text-xs font-semibold tracking-wide 
                       transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 shadow-[0_0_20px_rgba(6,182,212,0.35)]"
          >
            {isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Saving changes...</span>
              </>
            ) : (
              <span>Save Changes</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
