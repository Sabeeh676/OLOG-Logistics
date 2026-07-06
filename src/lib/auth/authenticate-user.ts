import { ApiError } from "@/lib/api/errors";
import { MOCK_USERS } from "@/lib/auth/constants";
import { userRequiresMfa } from "@/lib/auth/mfa";
import { verifyPassword } from "@/lib/auth/password";
import { dbUserToSessionUser } from "@/lib/auth/session";
import type { SessionUser } from "@/lib/auth/types";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

type AuthUserRow = {
  id: string;
  tenantId: string | null;
  email: string;
  passwordHash: string | null;
  mustChangePassword: boolean;
  role: SessionUser["role"];
  isActive: boolean;
  mfaEnabled: boolean;
  mfaVerifiedAt: Date | null;
  twoFactorSecret: string | null;
  tenant: { id: string; name: string; slug: string } | null;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    jobRole: SessionUser["jobRole"];
  } | null;
};

export type AuthResult = {
  sessionUser: SessionUser;
  mfaRequired: boolean;
  mustChangePassword: boolean;
};

/** Authenticates against provisioned User records (DB-first). */
export async function authenticateUser(
  email: string,
  password: string
): Promise<AuthResult> {
  const user = await validateUserCredentials(email, password);
  return {
    sessionUser: dbUserToSessionUser(user),
    mfaRequired: userRequiresMfa(user),
    mustChangePassword: user.mustChangePassword,
  };
}

export async function loadSessionUserById(
  userId: string
): Promise<SessionUser | null> {
  const user = await prisma.user.findFirst({
    where: { id: userId, isActive: true },
    include: {
      tenant: { select: { id: true, name: true, slug: true } },
      employee: { select: { id: true, firstName: true, lastName: true, jobRole: true } },
    },
  });

  if (!user) {
    return null;
  }

  return dbUserToSessionUser(user as AuthUserRow);
}

async function validateUserCredentials(
  email: string,
  password: string
): Promise<AuthUserRow> {
  const normalizedEmail = email.trim().toLowerCase();

  const candidates = await prisma.user.findMany({
    where: {
      email: { equals: normalizedEmail, mode: "insensitive" },
      isActive: true,
    },
    select: {
      id: true,
      tenantId: true,
      email: true,
      passwordHash: true,
      mustChangePassword: true,
      role: true,
      isActive: true,
      mfaEnabled: true,
      mfaVerifiedAt: true,
      twoFactorSecret: true,
      tenant: { select: { id: true, name: true, slug: true } },
      employee: { select: { id: true, firstName: true, lastName: true, jobRole: true } },
    },
  });

  for (const user of candidates) {
    if (!user.passwordHash) continue;
    const valid = await verifyPassword(password, user.passwordHash);
    if (valid) {
      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
      return user as AuthUserRow;
    }
  }

  if (env.auth.allowMockLogin) {
    const mock = MOCK_USERS.find(
      (u) =>
        u.email.toLowerCase() === normalizedEmail && u.password === password
    );
    if (mock) {
      const dbUser = await prisma.user.findFirst({
        where: { email: { equals: mock.email, mode: "insensitive" } },
        select: {
          id: true,
          tenantId: true,
          email: true,
          passwordHash: true,
          mustChangePassword: true,
          role: true,
          isActive: true,
          mfaEnabled: true,
          mfaVerifiedAt: true,
          twoFactorSecret: true,
          tenant: { select: { id: true, name: true, slug: true } },
          employee: { select: { id: true, firstName: true, lastName: true, jobRole: true } },
        },
      });
      if (dbUser?.passwordHash) {
        const valid = await verifyPassword(password, dbUser.passwordHash);
        if (valid) {
          return dbUser as AuthUserRow;
        }
      }
    }
  }

  throw new ApiError(401, "Invalid email or password");
}
