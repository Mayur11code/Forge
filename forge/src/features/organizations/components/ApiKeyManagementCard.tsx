"use client";

import { useState, useTransition } from "react";
import { CredentialPurpose, type CredentialStatus } from "@prisma/client";
import {
  saveOrgApiKeyAction,
  revokeOrgApiKeyAction,
  deleteOrgApiKeyAction,
} from "@/app/actions/settings/apiKeyActions";
import type { OrganizationCredentialMetadata } from "@/lib/security/vault";
import {
  Key,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  Trash2,
  Ban,
  Sparkles,
  Database,
  ExternalLink,
  Info,
} from "lucide-react";
import { toast } from "sonner";

interface ApiKeyManagementCardProps {
  orgId: string;
  orgSlug: string;
  role: "ADMIN" | "MEMBER" | "MANAGER";
  initialKeys: OrganizationCredentialMetadata[];
}

export default function ApiKeyManagementCard({
  orgId,
  role,
  initialKeys,
}: ApiKeyManagementCardProps) {
  const [keys, setKeys] = useState<OrganizationCredentialMetadata[]>(initialKeys);
  const [generationKeyInput, setGenerationKeyInput] = useState("");
  const [embeddingKeyInput, setEmbeddingKeyInput] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [activeSlot, setActiveSlot] = useState<CredentialPurpose | null>(null);

  const isAdmin = role === "ADMIN";

  const getKeyForPurpose = (purpose: CredentialPurpose) => {
    return keys.find((k) => k.purpose === purpose) || null;
  };

  const handleSaveKey = (purpose: CredentialPurpose) => {
    const rawKey = purpose === CredentialPurpose.GENERATION ? generationKeyInput : embeddingKeyInput;
    if (!rawKey.trim()) return;

    setErrorMessage(null);
    setSuccessMessage(null);
    setActiveSlot(purpose);

    startTransition(async () => {
      try {
        const result = await saveOrgApiKeyAction({
          orgId,
          purpose,
          apiKey: rawKey.trim(),
        });

        // Always clear client-side plaintext key immediately
        if (purpose === CredentialPurpose.GENERATION) {
          setGenerationKeyInput("");
        } else {
          setEmbeddingKeyInput("");
        }

        if (result.success && result.data) {
          const updatedMeta = result.data.metadata;
          setKeys((prev) => [
            ...prev.filter((k) => k.purpose !== purpose),
            updatedMeta,
          ]);
          const successMsg = `Successfully validated and activated ${purpose.toLowerCase()} key with Google Gemini.`;
          setSuccessMessage(successMsg);
          toast.success(successMsg);
        } else {
          const err = result.error || "Failed to validate candidate key. Your previous key remains active.";
          setErrorMessage(err);
          toast.error(err);
        }
      } catch (err) {
        const errStr = err instanceof Error ? err.message : "An unexpected error occurred during key validation.";
        setErrorMessage(errStr);
        toast.error(errStr);
      } finally {
        setActiveSlot(null);
      }
    });
  };

  const handleRevokeKey = (purpose: CredentialPurpose) => {
    if (!confirm(`Are you sure you want to revoke the ${purpose.toLowerCase()} key? AI operations for this purpose will stop using this key.`)) {
      return;
    }

    setErrorMessage(null);
    setSuccessMessage(null);
    setActiveSlot(purpose);

    startTransition(async () => {
      try {
        const result = await revokeOrgApiKeyAction({ orgId, purpose });
        if (result.success && result.data) {
          const updatedMeta = result.data;
          setKeys((prev) => [
            ...prev.filter((k) => k.purpose !== purpose),
            updatedMeta,
          ]);
          const msg = `Revoked ${purpose.toLowerCase()} key.`;
          setSuccessMessage(msg);
          toast.success(msg);
        } else {
          setErrorMessage(result.error || "Failed to revoke key.");
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "An unexpected error occurred.");
      } finally {
        setActiveSlot(null);
      }
    });
  };

  const handleDeleteKey = (purpose: CredentialPurpose) => {
    if (!confirm(`Are you sure you want to permanently delete the ${purpose.toLowerCase()} key from your organization vault?`)) {
      return;
    }

    setErrorMessage(null);
    setSuccessMessage(null);
    setActiveSlot(purpose);

    startTransition(async () => {
      try {
        const result = await deleteOrgApiKeyAction({ orgId, purpose });
        if (result.success) {
          setKeys((prev) => prev.filter((k) => k.purpose !== purpose));
          const msg = `Permanently removed ${purpose.toLowerCase()} key from vault.`;
          setSuccessMessage(msg);
          toast.success(msg);
        } else {
          setErrorMessage(result.error || "Failed to delete key.");
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "An unexpected error occurred.");
      } finally {
        setActiveSlot(null);
      }
    });
  };

  const renderStatusBadge = (status: CredentialStatus | "NOT_CONFIGURED") => {
    switch (status) {
      case "ACTIVE":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[10px] font-mono font-medium text-zinc-200 border border-white/[0.12] tracking-wider uppercase">
            <CheckCircle2 className="h-3 w-3 text-zinc-300" /> Active & Verified
          </span>
        );
      case "PENDING_VALIDATION":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-mono font-medium text-amber-300 border border-amber-500/20 tracking-wider uppercase">
            <Clock className="h-3 w-3" /> Validating
          </span>
        );
      case "INVALID":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2.5 py-0.5 text-[10px] font-mono font-medium text-rose-300 border border-rose-500/20 tracking-wider uppercase">
            <XCircle className="h-3 w-3" /> Invalid Key
          </span>
        );
      case "REVOKED":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-2.5 py-0.5 text-[10px] font-mono font-medium text-zinc-400 border border-zinc-800 tracking-wider uppercase">
            <Ban className="h-3 w-3" /> Revoked
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900/80 px-2.5 py-0.5 text-[10px] font-mono font-medium text-zinc-400 border border-zinc-800/80 tracking-wider uppercase">
            Not Configured (BYOK Required)
          </span>
        );
    }
  };

  const renderSlot = (
    purpose: CredentialPurpose,
    title: string,
    description: string,
    icon: React.ReactNode,
    value: string,
    setValue: (val: string) => void,
    placeholder: string
  ) => {
    const cred = getKeyForPurpose(purpose);
    const isSlotBusy = isPending && activeSlot === purpose;

    return (
      <div className="p-6 transition-colors hover:bg-white/[0.01]">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-900 border border-white/[0.08] text-zinc-300 shadow-sm mt-0.5">
              {icon}
            </div>
            <div>
              <h3 className="text-sm font-medium tracking-tight text-white">{title}</h3>
              <p className="text-xs text-zinc-400 mt-1 font-light leading-relaxed max-w-xl">{description}</p>
            </div>
          </div>
          <div className="shrink-0">{renderStatusBadge(cred?.status ?? "NOT_CONFIGURED")}</div>
        </div>

        {cred ? (
          <div className="mt-4 rounded-xl bg-zinc-900/30 border border-white/[0.06] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
              <div className="flex items-center gap-2.5">
                <span className="text-zinc-200 font-medium tracking-widest">
                  ••••••••••••{cred.last4}
                </span>
                <span className="text-zinc-700">|</span>
                <span className="text-zinc-400">Version: v{cred.keyVersion}</span>
                {cred.lastValidatedAt && (
                  <>
                    <span className="text-zinc-700">|</span>
                    <span className="text-zinc-500 font-light">
                      Validated: {new Date(cred.lastValidatedAt).toLocaleDateString()}
                    </span>
                  </>
                )}
              </div>

              {isAdmin && (
                <div className="flex items-center gap-3">
                  {cred.status === "ACTIVE" && (
                    <button
                      type="button"
                      onClick={() => handleRevokeKey(purpose)}
                      disabled={isSlotBusy}
                      className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-amber-300 font-medium text-xs transition-colors disabled:opacity-50"
                    >
                      <Ban className="h-3.5 w-3.5" /> Revoke
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteKey(purpose)}
                    disabled={isSlotBusy}
                    className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-rose-400 font-medium text-xs transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-3.5 flex items-center gap-2 text-xs font-mono text-zinc-400 bg-zinc-900/30 border border-white/[0.06] px-3.5 py-2.5 rounded-xl">
            <Info className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <span className="font-light">No organization credential in vault. Enter your Gemini API key below to unlock AI assistant & agent runs.</span>
          </div>
        )}

        {isAdmin && (
          <div className="mt-4 pt-3 border-t border-white/[0.04]">
            <label
              htmlFor={`input-${purpose}`}
              className="block text-[11px] font-medium text-zinc-300 mb-1.5 font-mono uppercase tracking-wider"
            >
              {cred ? `Replace ${title} (Zero-Downtime Hot Swap)` : `Add ${title}`}
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id={`input-${purpose}`}
                type="password"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={placeholder}
                disabled={isSlotBusy}
                className="flex-1 rounded-xl border border-white/[0.08] bg-zinc-900/40 px-3.5 py-2.5 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-400/20 disabled:bg-zinc-900/20 transition-all"
              />
              <button
                type="button"
                onClick={() => handleSaveKey(purpose)}
                disabled={isSlotBusy || !value.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-mono px-4 py-2 text-xs font-medium tracking-tight disabled:opacity-40 transition-all shadow-[0_0_20px_rgba(255,255,255,0.12)] shrink-0 active:scale-[0.98]"
              >
                {isSlotBusy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Validating with Google...</span>
                  </>
                ) : (
                  <span>Validate & Store</span>
                )}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-zinc-500 font-mono font-light">
              Keys are tested against Google Gemini live before activation. If validation fails, your current active key is never disrupted.
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/[0.08] bg-[#09090b]/80 backdrop-blur-2xl shadow-2xl mt-8">
      {/* Subtle Top Monochrome Hairline Accent */}
      <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-white/20 to-transparent" />

      {/* Vault Header */}
      <div className="border-b border-white/[0.06] bg-zinc-900/30 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 border border-white/[0.08] text-zinc-300">
              <Key className="h-4 w-4 text-zinc-300" />
            </div>
            <div>
              <h2 className="text-base font-light tracking-tight text-white">
                Cryptographic AI Credential Vault (BYOK)
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400 font-light">
                Tenant-scoped Google Gemini credentials for private agent loops, workflow tasks, and vector embeddings.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/[0.1] px-3 py-1 text-[10px] font-mono font-medium tracking-widest text-zinc-300 uppercase">
            <ShieldCheck className="h-3.5 w-3.5 text-zinc-300" /> AES-256-GCM Envelope Encryption
          </span>
        </div>

        {/* Informative Guidance Banner */}
        <div className="mt-4 rounded-xl bg-zinc-900/30 border border-white/[0.06] p-4 text-xs text-zinc-300 space-y-1.5">
          <div className="flex items-center gap-2 font-medium text-zinc-200 font-mono tracking-wide">
            <Info className="h-4 w-4 text-zinc-400 shrink-0" />
            <span>Multi-Tenant AI Entitlement Architecture</span>
          </div>
          <p className="text-zinc-400 font-light leading-relaxed pl-6">
            Forge requires either an active subscription or a configured BYOK generation key to chat with the AI assistant. 
            Keys are encrypted using hardware-backed AES-256-GCM before database write and never leave your tenant security boundary.
          </p>
          <div className="pl-6 pt-1">
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-300 hover:text-white underline"
            >
              <span>Get a free Gemini API key from Google AI Studio</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {!isAdmin && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-zinc-900/60 border border-white/[0.08] p-3 text-xs text-zinc-300">
            <AlertTriangle className="h-4 w-4 shrink-0 text-zinc-400" />
            <span>Only organization administrators have authority to add or revoke cryptographic credentials.</span>
          </div>
        )}
      </div>

      {/* Notifications */}
      {errorMessage && (
        <div className="border-b border-rose-500/20 bg-rose-950/40 p-4 text-xs text-rose-300 flex items-start gap-2.5 font-mono">
          <XCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
          <div className="flex-1 font-medium">{errorMessage}</div>
        </div>
      )}
      {successMessage && (
        <div className="border-b border-emerald-500/20 bg-emerald-950/40 p-4 text-xs text-emerald-300 flex items-start gap-2.5 font-mono">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
          <div className="flex-1 font-medium">{successMessage}</div>
        </div>
      )}

      {/* Slots */}
      <div className="divide-y divide-white/[0.05]">
        {renderSlot(
          CredentialPurpose.GENERATION,
          "Text Generation & Agent Loop Key",
          "Powers the AI chat assistant, autonomous tool execution, workflow graph synthesis, and triage categorization with Gemini 2.5 Flash / Pro models.",
          <Sparkles className="h-4 w-4 text-zinc-300" />,
          generationKeyInput,
          setGenerationKeyInput,
          "AIzaSy..."
        )}

        {renderSlot(
          CredentialPurpose.EMBEDDING,
          "Vector Embedding & Semantic Search Key",
          "Used for document chunking, task embeddings, semantic cache lookups, and pinecone vector indexing with text-embedding-004.",
          <Database className="h-4 w-4 text-zinc-300" />,
          embeddingKeyInput,
          setEmbeddingKeyInput,
          "AIzaSy..."
        )}
      </div>
    </div>
  );
}
