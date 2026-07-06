import { createHash, randomBytes } from "crypto";
import { ApiError } from "@/lib/api/errors";
import { resolvePublicAppUrl } from "@/lib/http/public-origin";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";

const INVITE_TTL_HOURS = 72;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function buildActivationUrl(
  token: string,
  appBaseUrl?: string
): string {
  const base = (appBaseUrl ?? resolvePublicAppUrl()).replace(/\/$/, "");
  return `${base}/activate?token=${encodeURIComponent(token)}`;
}

/** Issues a single-use activation link for a provisioned user. */
export async function createUserInvitation(
  tenantId: string,
  userId: string,
  options?: { appBaseUrl?: string }
): Promise<{ token: string; activationUrl: string; expiresAt: Date }> {
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId, isActive: true },
  });

  if (!user) {
    throw new ApiError(404, "User account not found for this employee.");
  }

  if (user.passwordHash && !user.mustChangePassword) {
    throw new ApiError(400, "This employee has already activated their account.");
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000);

  await prisma.$transaction([
    prisma.userInvitation.updateMany({
      where: { tenantId, userId, usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.userInvitation.create({
      data: withTenant(tenantId, {
        userId,
        tokenHash,
        expiresAt,
      }),
    }),
  ]);

  return {
    token,
    activationUrl: buildActivationUrl(token, options?.appBaseUrl),
    expiresAt,
  };
}

export async function validateInvitationToken(token: string) {
  const tokenHash = hashToken(token);
  const now = new Date();

  const invitation = await prisma.userInvitation.findFirst({
    where: {
      tokenHash,
      usedAt: null,
      expiresAt: { gt: now },
    },
    include: {
      user: {
        include: {
          tenant: { select: { name: true } },
          employee: {
            select: { firstName: true, lastName: true },
          },
        },
      },
    },
  });

  if (!invitation) {
    throw new ApiError(400, "This activation link is invalid or has expired.");
  }

  if (invitation.user.passwordHash && !invitation.user.mustChangePassword) {
    throw new ApiError(400, "This account has already been activated.");
  }

  const name = invitation.user.employee
    ? `${invitation.user.employee.firstName} ${invitation.user.employee.lastName}`.trim()
    : invitation.user.email;

  return {
    invitationId: invitation.id,
    email: invitation.user.email,
    name,
    tenantName: invitation.user.tenant?.name ?? "Your company",
    expiresAt: invitation.expiresAt.toISOString(),
  };
}

export async function activateUserWithToken(
  token: string,
  passwordHash: string
) {
  const tokenHash = hashToken(token);
  const now = new Date();

  const invitation = await prisma.userInvitation.findFirst({
    where: {
      tokenHash,
      usedAt: null,
      expiresAt: { gt: now },
    },
    include: {
      user: {
        include: {
          tenant: { select: { id: true, name: true, slug: true } },
          employee: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });

  if (!invitation) {
    throw new ApiError(400, "This activation link is invalid or has expired.");
  }

  if (invitation.user.passwordHash && !invitation.user.mustChangePassword) {
    throw new ApiError(400, "This account has already been activated.");
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: invitation.userId },
      data: {
        passwordHash,
        mustChangePassword: false,
        tempPasswordIssuedAt: null,
        lastLoginAt: new Date(),
      },
    }),
    prisma.userInvitation.update({
      where: { id: invitation.id },
      data: { usedAt: new Date() },
    }),
    prisma.userInvitation.updateMany({
      where: {
        tenantId: invitation.tenantId,
        userId: invitation.userId,
        id: { not: invitation.id },
        usedAt: null,
      },
      data: { usedAt: new Date() },
    }),
  ]);

  const activatedUser = await prisma.user.findFirst({
    where: { id: invitation.userId },
    include: {
      tenant: { select: { id: true, name: true, slug: true } },
      employee: {
        select: { id: true, firstName: true, lastName: true, jobRole: true },
      },
    },
  });

  if (!activatedUser) {
    throw new ApiError(500, "Activated account could not be loaded.");
  }

  return activatedUser;
}
