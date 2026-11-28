// src/components/ui/EmptyState.tsx
import React from "react";
import Link from "next/link";
import { type LucideIcon, ArrowRight } from "lucide-react";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: {
    label: string;
    href?: string;
    onClick?: () => void;
    permission?: boolean; // When false, suppresses create CTA per RBAC rules
  };
  secondaryAction?: {
    label: string;
    href?: string;
    onClick?: () => void;
  };
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
  className = "",
}: EmptyStateProps) {
  const showAction = action && action.permission !== false;

  return (
    <div
      data-testid="empty-state"
      className={`py-16 px-6 border border-dashed border-zinc-800/80 rounded-2xl flex flex-col items-center justify-center text-center bg-zinc-950/40 select-none ${className}`}
    >
      {Icon && (
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-zinc-400 mb-4 shadow-inner">
          <Icon size={22} className="text-zinc-300" />
        </div>
      )}

      <h3 className="text-sm font-mono font-bold text-zinc-100 tracking-tight mb-1.5">
        {title}
      </h3>

      <p className="text-xs font-mono text-zinc-500 max-w-md leading-relaxed mb-6">
        {description}
      </p>

      {(showAction || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {showAction && (
            action.href ? (
              <Link
                href={action.href}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-mono font-semibold tracking-wider transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 shadow-[0_4px_16px_rgba(255,255,255,0.12)]"
              >
                <span>{action.label}</span>
                <ArrowRight size={13} />
              </Link>
            ) : (
              <button
                type="button"
                onClick={action.onClick}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-mono font-semibold tracking-wider transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 shadow-[0_4px_16px_rgba(255,255,255,0.12)]"
              >
                <span>{action.label}</span>
                <ArrowRight size={13} />
              </button>
            )
          )}

          {secondaryAction && (
            secondaryAction.href ? (
              <Link
                href={secondaryAction.href}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-300 text-xs font-mono transition-colors"
              >
                <span>{secondaryAction.label}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={secondaryAction.onClick}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-300 text-xs font-mono transition-colors"
              >
                <span>{secondaryAction.label}</span>
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

export default EmptyState;
