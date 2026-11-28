import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth/auth.config";
import { NextResponse } from "next/server";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { pathname } = req.nextUrl;

  // FC-034: Case normalization for legacy uppercase /Tasks route
  // Next.js router handles URLs case-insensitively in redirects(), which causes
  // infinite redirect loops when changing case only. Middleware performs strict
  // case-sensitive 308 permanent redirect while preserving query parameters.
  if (pathname.includes("/Tasks")) {
    const newUrl = req.nextUrl.clone();
    newUrl.pathname = pathname.replace(/\/Tasks(?=\/|$)/, "/tasks");
    return NextResponse.redirect(newUrl, 308);
  }
});

export const config = {
  // Protects all routes except static assets and images
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
