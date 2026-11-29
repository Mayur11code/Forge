"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  Check,
  Plus,
  Building2,
  ExternalLink,
} from "lucide-react";

export interface OrgSummary {
  id: string;
  name: string;
  slug: string;
  role: string;
  logo?: string | null;
}

interface OrgSwitcherProps {
  currentOrg: OrgSummary;
  organizations: OrgSummary[];
}

export function OrgSwitcher({ currentOrg, organizations }: OrgSwitcherProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleSelectOrg = (slug: string) => {
    setIsOpen(false);
    if (slug !== currentOrg.slug) {
      router.push(`/org/${slug}/dashboard`);
    }
  };

  return (
    <div className={`relative ${isOpen ? "z-50" : "z-10"}`} ref={dropdownRef}>
      {/* Trigger Button - Atmospheric Monochromatic Noir Framing */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#09090d]/90 border border-white/[0.08] hover:border-white/20 hover:bg-white/[0.03] transition-all text-left group focus:outline-none focus:ring-1 focus:ring-white/20 shadow-sm"
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label="Switch organization"
      >
        <div className="w-6 h-6 rounded-lg bg-[#14141c] border border-white/10 text-zinc-200 flex items-center justify-center text-[11px] font-mono font-bold uppercase shrink-0 shadow-inner">
          {currentOrg.name.charAt(0) || "O"}
        </div>

        <div className="flex flex-col min-w-0 pr-1">
          <span className="text-xs font-semibold text-zinc-100 truncate max-w-[130px] md:max-w-[170px]">
            {currentOrg.name}
          </span>
          <span className="text-[10px] text-zinc-500 font-mono truncate">
            {currentOrg.slug}
          </span>
        </div>

        <span className="text-[9px] uppercase font-mono font-semibold px-1.5 py-0.5 rounded-md bg-white/[0.04] text-zinc-400 border border-white/[0.06] hidden sm:inline-block">
          {currentOrg.role}
        </span>

        <ChevronDown
          className={`w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-300 transition-transform duration-200 shrink-0 ${
            isOpen ? "rotate-180 text-zinc-200" : ""
          }`}
        />
      </button>

      {/* Dropdown Menu - Frosted Obsidian Framing */}
      {isOpen && (
        <div className="absolute left-0 mt-2 w-72 rounded-2xl bg-[#09090d]/98 border border-white/[0.1] shadow-[0_20px_50px_rgba(0,0,0,0.9)] p-2 z-[100] animate-in fade-in zoom-in-95 duration-150 text-zinc-100 backdrop-blur-2xl">
          {/* Header */}
          <div className="px-3 py-2 text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500 border-b border-white/[0.06] mb-1 flex items-center justify-between">
            <span>Workspaces ({organizations.length})</span>
            <Link
              href="/select-org"
              onClick={() => setIsOpen(false)}
              className="text-zinc-400 hover:text-white font-mono text-[10px] normal-case flex items-center gap-1 transition-colors"
            >
              <span>Switch All</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </Link>
          </div>

          {/* Org List */}
          <div className="max-h-60 overflow-y-auto space-y-1 py-1 custom-scrollbar">
            {organizations.map((org) => {
              const isSelected = org.slug === currentOrg.slug;
              return (
                <button
                  key={org.id}
                  onClick={() => handleSelectOrg(org.slug)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-all ${
                    isSelected
                      ? "bg-white/[0.06] text-white border border-white/10"
                      : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03] border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono font-bold uppercase shrink-0 border ${
                        isSelected
                          ? "bg-white/[0.12] border-white/25 text-white"
                          : "bg-[#14141c] border-white/[0.08] text-zinc-400"
                      }`}
                    >
                      {org.name.charAt(0) || "O"}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-medium truncate text-zinc-200">
                        {org.name}
                      </span>
                      <span className="text-[10px] text-zinc-500 font-mono truncate">
                        {org.slug}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[9px] uppercase font-mono px-1.5 py-0.5 rounded bg-white/[0.04] text-zinc-500 border border-white/[0.05]">
                      {org.role}
                    </span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-zinc-200 ml-1" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Footer - Create New Workspace */}
          <div className="pt-2 mt-1 border-t border-white/[0.06]">
            <Link
              href="/onboarding"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-mono text-zinc-400 hover:text-white hover:bg-white/[0.04] transition-all group"
            >
              <div className="w-5 h-5 rounded-md border border-white/[0.1] bg-white/[0.03] flex items-center justify-center group-hover:border-white/30 text-zinc-400 group-hover:text-white transition-colors">
                <Plus className="w-3 h-3" />
              </div>
              <span>Create new organization</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
