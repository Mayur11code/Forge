// Tests for Google OAuth configuration & Auth.js callbacks in auth.config.ts and auth.ts

jest.mock("server-only", () => ({}));
jest.mock("next-auth", () => ({
  __esModule: true,
  default: jest.fn((config: Record<string, unknown>) => ({
    handlers: { GET: jest.fn(), POST: jest.fn() },
    auth: jest.fn(),
    signIn: jest.fn(),
    signOut: jest.fn(),
    __config: config,
  })),
}));
jest.mock("next-auth/providers/google", () => ({
  __esModule: true,
  default: jest.fn((options: Record<string, unknown>) => ({
    id: "google",
    type: "oidc",
    options,
  })),
}));
jest.mock("next-auth/providers/credentials", () => ({
  __esModule: true,
  default: jest.fn((options: Record<string, unknown>) => ({
    id: "credentials",
    type: "credentials",
    options,
  })),
}));
jest.mock("@auth/prisma-adapter", () => ({
  PrismaAdapter: jest.fn(() => ({ __adapter: "prisma" })),
}));
jest.mock("@/lib/prisma/db", () => ({
  db: {
    user: {
      findUnique: jest.fn(),
    },
  },
}));

import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { db } from "@/lib/prisma/db";
import { authConfig } from "@/lib/auth/auth.config";
import "@/lib/auth/auth";

type CapturedAuthConfig = {
  pages: { signIn: string; error: string };
  callbacks: {
    signIn: (params: {
      account?: { provider?: string } | null;
      profile?: { email?: string; email_verified?: boolean } | null;
    }) => boolean;
    redirect: (params: { url: string; baseUrl: string }) => Promise<string>;
  };
};

describe("Google OAuth Auth.js configuration and callbacks", () => {
  const capturedConfig = (NextAuth as unknown as jest.Mock).mock
    .calls[0][0] as CapturedAuthConfig;

  it("configures error routing to /login and select_account prompt on Google provider", () => {
    expect(authConfig.pages).toEqual({
      signIn: "/login",
      error: "/login",
    });

    expect(Google).toHaveBeenCalledWith(
      expect.objectContaining({
        authorization: {
          params: {
            prompt: "select_account",
          },
        },
      })
    );
  });

  it("normalizes email in Credentials.authorize and rejects OAuth-only accounts without password", async () => {
    const credentialsCall = (Credentials as unknown as jest.Mock).mock.calls[0][0] as {
      authorize: (creds: { email?: string; password?: string }) => Promise<unknown>;
    };

    (db.user.findUnique as jest.Mock).mockResolvedValueOnce({
      id: "oauth_user_1",
      email: "oauth@example.com",
      name: "OAuth User",
      password: null,
    });

    const result = await credentialsCall.authorize({
      email: "  OAuth@Example.COM ",
      password: "SomePassword123!",
    });

    expect(db.user.findUnique).toHaveBeenCalledWith({
      where: { email: "oauth@example.com" },
    });
    expect(result).toBeNull();
  });

  describe("signIn callback", () => {
    const signIn = authConfig.callbacks.signIn;

    it("allows Google sign-in when email_verified is true and email is present", () => {
      expect(
        signIn({
          account: { provider: "google" },
          profile: { email: "alice@example.com", email_verified: true },
        } as Parameters<typeof signIn>[0])
      ).toBe(true);
    });

    it("rejects Google sign-in when email_verified is false or missing", () => {
      expect(
        signIn({
          account: { provider: "google" },
          profile: { email: "alice@example.com", email_verified: false },
        } as Parameters<typeof signIn>[0])
      ).toBe(false);

      expect(
        signIn({
          account: { provider: "google" },
          profile: { email: "alice@example.com" },
        } as Parameters<typeof signIn>[0])
      ).toBe(false);
    });

    it("rejects Google sign-in when email is missing", () => {
      expect(
        signIn({
          account: { provider: "google" },
          profile: { email_verified: true },
        } as Parameters<typeof signIn>[0])
      ).toBe(false);
    });

    it("allows non-Google providers (e.g. credentials)", () => {
      expect(
        signIn({
          account: { provider: "credentials" },
          profile: undefined,
        } as Parameters<typeof signIn>[0])
      ).toBe(true);
    });
  });

  describe("redirect callback", () => {
    const baseUrl = "http://localhost:3000";
    const redirect = capturedConfig.callbacks.redirect;

    it("preserves safe relative callbackUrl paths such as /invite/[token]", async () => {
      await expect(
        redirect({ url: "/invite/tok_abc123", baseUrl })
      ).resolves.toBe("http://localhost:3000/invite/tok_abc123");
    });

    it("preserves safe same-origin absolute URLs", async () => {
      await expect(
        redirect({ url: "http://localhost:3000/org/acme/tasks", baseUrl })
      ).resolves.toBe("http://localhost:3000/org/acme/tasks");
    });

    it("prevents /login and /signup redirect loops by sending to /router", async () => {
      await expect(redirect({ url: "/login", baseUrl })).resolves.toBe(
        "http://localhost:3000/router"
      );
      await expect(
        redirect({ url: "http://localhost:3000/signup", baseUrl })
      ).resolves.toBe("http://localhost:3000/router");
    });

    it("blocks open-redirect attempts and falls back to /router", async () => {
      await expect(
        redirect({ url: "https://evil.example.com/phish", baseUrl })
      ).resolves.toBe("http://localhost:3000/router");

      await expect(
        redirect({ url: "//evil.example.com/phish", baseUrl })
      ).resolves.toBe("http://localhost:3000/router");

      await expect(
        redirect({ url: "/\\evil.example.com", baseUrl })
      ).resolves.toBe("http://localhost:3000/router");
    });
  });
});
