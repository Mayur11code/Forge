"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { Loader2 } from "lucide-react";

interface GoogleOAuthButtonProps {
  callbackUrl?: string;
  disabled?: boolean;
  label?: string;
  onAuthStart?: () => void;
  onAuthError?: (message: string) => void;
}

function resolveSafeCallbackUrl(callbackUrl?: string): string {
  if (!callbackUrl) {
    return "/router";
  }

  if (
    callbackUrl.startsWith("/") &&
    !callbackUrl.startsWith("//") &&
    !callbackUrl.includes("\\")
  ) {
    return callbackUrl;
  }

  if (typeof window !== "undefined") {
    try {
      const parsed = new URL(callbackUrl);
      if (parsed.origin === window.location.origin) {
        return parsed.toString();
      }
    } catch {
      // Fall back to /router on malformed callbackUrl
    }
  }

  return "/router";
}

export function GoogleOAuthButton({
  callbackUrl,
  disabled = false,
  label = "Continue with Google",
  onAuthStart,
  onAuthError,
}: GoogleOAuthButtonProps) {
  const [isRedirecting, setIsRedirecting] = useState(false);

  const handleGoogleSignIn = async () => {
    if (disabled || isRedirecting) return;

    setIsRedirecting(true);
    onAuthStart?.();

    try {
      const targetUrl = resolveSafeCallbackUrl(callbackUrl);
      await signIn("google", { callbackUrl: targetUrl });
    } catch {
      setIsRedirecting(false);
      onAuthError?.("Unable to initiate Google sign-in. Please try again.");
    }
  };

  return (
    <button
      type="button"
      onClick={handleGoogleSignIn}
      disabled={disabled || isRedirecting}
      className="w-full py-3 px-4 border border-white/[0.14] bg-white/[0.03] hover:bg-white/[0.08] hover:border-white/30 active:bg-white/[0.05] text-zinc-100 font-mono text-xs font-medium tracking-wider transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2.5 cursor-pointer"
    >
      {isRedirecting ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin text-zinc-300" />
          <span>Redirecting to Google...</span>
        </>
      ) : (
        <>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="w-4 h-4 shrink-0"
          >
            <path
              fill="#EA4335"
              d="M12 5.04c1.64 0 3.12.56 4.28 1.66l3.2-3.2C17.54 1.68 14.96.6 12 .6 7.36.6 3.36 3.26 1.44 7.14l3.74 2.9C6.08 7.22 8.8 5.04 12 5.04z"
            />
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.94 3.71-8.7z"
            />
            <path
              fill="#FBBC05"
              d="M5.18 14.96A7.17 7.17 0 0 1 4.8 12c0-1.03.18-2.02.38-2.96l-3.74-2.9A11.41 11.41 0 0 0 .6 12c0 1.84.44 3.58 1.24 5.14l3.34-2.18z"
            />
            <path
              fill="#34A853"
              d="M12 23.4c3.1 0 5.71-1.02 7.61-2.77l-3.71-2.88c-1.03.69-2.35 1.1-3.9 1.1-3.2 0-5.92-2.18-6.82-5.09l-3.74 2.9C3.36 20.54 7.36 23.4 12 23.4z"
            />
          </svg>
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
