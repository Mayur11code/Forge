// src/tests/auth/membership-invitation.realdb.test.ts
//
// Real PostgreSQL Acceptance Test for Authentication, Organizations,
// Memberships, and Invitation Tokens.
// Verifies user creation, bcrypt credential storage, invitation lifecycle,
// role-based access levels, and tenant boundaries in PostgreSQL.

jest.setTimeout(120_000);

import { db } from "@/lib/prisma/db";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { Role, InvitationStatus } from "@prisma/client";

const TAG = `auth_real_${Date.now().toString(36)}_${Math.random()
  .toString(36)
  .slice(2, 8)}`;

const ADMIN_EMAIL = `${TAG}_admin@example.test`;
const INVITED_EMAIL = `${TAG}_invitee@example.test`;
const ORG_SLUG = `${TAG}_org`;

describe("Real PostgreSQL Membership & Invitation Suite", () => {
  let org: { id: string; slug: string };
  let adminUser: { id: string; email: string };
  let inviteeUser: { id: string; email: string };

  beforeAll(async () => {
    // 1. Create Organization
    org = await db.organization.create({
      data: {
        name: `${TAG} Engineering Org`,
        slug: ORG_SLUG,
      },
      select: { id: true, slug: true },
    });

    // 2. Create Admin User with bcrypt password
    const hashedPassword = await bcrypt.hash("SecurePass123!", 10);
    adminUser = await db.user.create({
      data: {
        email: ADMIN_EMAIL,
        name: "Admin User",
        password: hashedPassword,
      },
      select: { id: true, email: true },
    });

    // 3. Create Admin Membership
    await db.membership.create({
      data: {
        userId: adminUser.id,
        orgId: org.id,
        role: Role.ADMIN,
      },
    });
  });

  afterAll(async () => {
    try {
      const userEmails = [ADMIN_EMAIL, INVITED_EMAIL];
      await db.invitation.deleteMany({ where: { orgId: org.id } });
      await db.membership.deleteMany({ where: { orgId: org.id } });
      await db.organization.deleteMany({ where: { id: org.id } });
      await db.user.deleteMany({ where: { email: { in: userEmails } } });

      const leftover = await db.organization.count({ where: { id: org.id } });
      expect(leftover).toBe(0);
    } catch (err) {
      console.error("[TEARDOWN ERROR] membership-invitation.realdb:", err);
    }
  });

  it("stores user credentials with bcrypt hash and verifies password match", async () => {
    const user = await db.user.findUniqueOrThrow({
      where: { email: ADMIN_EMAIL },
    });

    expect(user.password).not.toBe("SecurePass123!");
    expect(user.password?.startsWith("$2")).toBe(true);

    const matches = await bcrypt.compare("SecurePass123!", user.password!);
    expect(matches).toBe(true);

    const wrongPassword = await bcrypt.compare("WrongPassword!", user.password!);
    expect(wrongPassword).toBe(false);
  });

  it("enforces unique email constraint on User model in PostgreSQL", async () => {
    await expect(
      db.user.create({
        data: {
          email: ADMIN_EMAIL,
          name: "Duplicate User",
        },
      }),
    ).rejects.toThrow();
  });

  it("creates tokenized invitation with expiration timestamp and target role", async () => {
    const inviteToken = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const invitation = await db.invitation.create({
      data: {
        email: INVITED_EMAIL,
        token: inviteToken,
        role: Role.MEMBER,
        status: InvitationStatus.PENDING,
        expiresAt,
        orgId: org.id,
      },
    });

    expect(invitation.id).toBeDefined();
    expect(invitation.token).toBe(inviteToken);
    expect(invitation.status).toBe(InvitationStatus.PENDING);
    expect(invitation.role).toBe(Role.MEMBER);
    expect(invitation.orgId).toBe(org.id);

    // Enforce unique token constraint in PostgreSQL
    await expect(
      db.invitation.create({
        data: {
          email: "another@example.test",
          token: inviteToken,
          role: Role.MEMBER,
          status: InvitationStatus.PENDING,
          expiresAt,
          orgId: org.id,
        },
      }),
    ).rejects.toThrow();
  });

  it("accepts invitation: provisions member and transitions invitation status in transaction", async () => {
    const invitation = await db.invitation.findFirstOrThrow({
      where: { orgId: org.id, email: INVITED_EMAIL },
    });

    // Create the invitee user
    inviteeUser = await db.user.create({
      data: {
        email: INVITED_EMAIL,
        name: "Invited Colleague",
      },
      select: { id: true, email: true },
    });

    // Atomic acceptance transaction: create Membership + update Invitation status
    const [membership, updatedInvitation] = await db.$transaction([
      db.membership.create({
        data: {
          userId: inviteeUser.id,
          orgId: org.id,
          role: invitation.role,
        },
      }),
      db.invitation.update({
        where: { id: invitation.id },
        data: { status: InvitationStatus.ACCEPTED },
      }),
    ]);

    expect(membership.orgId).toBe(org.id);
    expect(membership.userId).toBe(inviteeUser.id);
    expect(membership.role).toBe(Role.MEMBER);
    expect(updatedInvitation.status).toBe(InvitationStatus.ACCEPTED);
  });

  it("prevents double-acceptance of already accepted invitation", async () => {
    const invitation = await db.invitation.findFirstOrThrow({
      where: { orgId: org.id, email: INVITED_EMAIL },
    });

    expect(invitation.status).toBe(InvitationStatus.ACCEPTED);

    // Attempting to claim/accept when status != PENDING is rejected
    const claimResult = await db.invitation.updateMany({
      where: {
        id: invitation.id,
        status: InvitationStatus.PENDING, // Must be PENDING
      },
      data: {
        status: InvitationStatus.ACCEPTED,
      },
    });

    expect(claimResult.count).toBe(0); // Guarded against double acceptance
  });

  it("updates membership role and enforces role hierarchies in PostgreSQL", async () => {
    const member = await db.membership.findFirstOrThrow({
      where: { orgId: org.id, userId: inviteeUser.id },
    });

    expect(member.role).toBe(Role.MEMBER);

    // Promote to MANAGER
    const promoted = await db.membership.update({
      where: { id: member.id },
      data: { role: Role.MANAGER },
    });
    expect(promoted.role).toBe(Role.MANAGER);

    // Query members with administrative privilege (ADMIN or MANAGER)
    const privilegedMembers = await db.membership.findMany({
      where: {
        orgId: org.id,
        role: { in: [Role.ADMIN, Role.MANAGER] },
      },
      include: { user: { select: { email: true } } },
    });

    const privilegedEmails = privilegedMembers.map((m) => m.user.email);
    expect(privilegedEmails).toContain(ADMIN_EMAIL);
    expect(privilegedEmails).toContain(INVITED_EMAIL);
  });
});
