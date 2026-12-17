import "server-only";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { db } from "@/lib/prisma/db";
import bcrypt from "bcryptjs";
import { authConfig } from "./auth.config";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  debug: process.env.NODE_ENV === "development",
  adapter: PrismaAdapter(db),

  session: {
    strategy: "jwt",
    maxAge: 60 * 60, // 1 hour
  },

  secret: process.env.AUTH_SECRET,

  providers: [
    ...authConfig.providers,

    Credentials({
      name: "Credentials",
      async authorize(credentials) {
        try {
          if (!credentials?.email || !credentials?.password) {
            return null;
          }

          const normalizedEmail = String(credentials.email).trim().toLowerCase();
          const user = await db.user.findUnique({
            where: { email: normalizedEmail },
          });

          // No user OR OAuth-only user
          if (!user || !user.password) {
            return null;
          }

          const isValid = await bcrypt.compare(
            credentials.password as string,
            user.password
          );

          if (!isValid) {
            return null;
          }

          // ✅ Identity only
          return {
            id: user.id,
            email: user.email,
            name: user.name,
          };
        } catch (error) {
          console.error("Auth authorize error:", error);
          return null;
        }
      },
    }),
  ],

  callbacks: {
    ...authConfig.callbacks,

    // ✅ Identity-only JWT
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },

    // ✅ Identity-only session
    async session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = token.id as string;
      }
      return session;
    },

    // ✅ Safe post-login redirect (preserves same-origin callbackUrl, e.g. /invite/[token])
    async redirect({ url, baseUrl }) {
      if (url.startsWith("/") && !url.startsWith("//") && !url.includes("\\")) {
        if (url === "/login" || url === "/signup") {
          return `${baseUrl}/router`;
        }
        return `${baseUrl}${url}`;
      }

      try {
        const parsed = new URL(url);
        if (parsed.origin === baseUrl) {
          if (parsed.pathname === "/login" || parsed.pathname === "/signup") {
            return `${baseUrl}/router`;
          }
          return parsed.toString();
        }
      } catch {
        // Invalid URL -> fall back to /router
      }

      return `${baseUrl}/router`;
    },
  },
});
