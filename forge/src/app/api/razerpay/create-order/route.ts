// src/app/api/razerpay/create-order/route.ts
/**
 * FC-033: Commercial Checkout Decommissioning (Release 1 Developer Edition / Team Preview)
 *
 * Forge Release 1 operates as an unrestricted Developer Edition / Team Preview.
 * Active commercial checkout is decommissioned. Direct calls receive 410 Gone.
 * S2 security gates (authentication and ADMIN authorization) remain strictly enforced.
 */
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { db } from "@/lib/prisma/db";

export async function POST(req: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { orgId } = await req.json();

    if (!orgId) {
      return NextResponse.json(
        { error: "orgId is required" },
        { status: 400 }
      );
    }

    const membership = await db.membership.findUnique({
      where: { userId_orgId: { userId, orgId } },
      select: { role: true },
    });

    if (!membership || membership.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // FC-033: Active commercial checkout is decommissioned.
    // Return 410 Gone to indicate the commercial checkout flow has been retired for Release 1.
    return NextResponse.json(
      {
        error: "Commercial billing and checkout are decommissioned for Release 1. Forge operates in unrestricted Developer Edition / Team Preview.",
        decommissioned: true,
      },
      { status: 410 }
    );
  } catch (error) {
    console.error("Create subscription rejected (decommissioned):", error);
    return NextResponse.json(
      { error: "Commercial checkout is decommissioned" },
      { status: 410 }
    );
  }
}
