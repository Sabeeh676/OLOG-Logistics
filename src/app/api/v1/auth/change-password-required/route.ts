import { z } from "zod";
import { handleApiError, ApiError } from "@/lib/api/errors";
import { createAuthenticatedJsonResponse } from "@/lib/auth/auth-response";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import {
  assertMobileAppLoginAllowed,
  assertMobileFieldAppAccess,
  isMobileClientRequest,
} from "@/lib/auth/mobile-access";
import { hashPassword, validatePasswordStrength } from "@/lib/auth/password";
import { verifyPasswordChangeChallengeToken } from "@/lib/auth/password-change-challenge";
import { createSessionToken } from "@/lib/auth/session";
import { dbUserToSessionUser } from "@/lib/auth/session";
import { ensureAuthSchema } from "@/lib/db/ensure-auth-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { handleOptionsRequest } from "@/lib/api/handle-options";

const changePasswordRequiredSchema = z.object({
  changeToken: z.string().min(1),
  password: z.string().min(8),
});

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

export async function POST(request: Request) {
  try {
    await ensureAuthSchema();
    const body = changePasswordRequiredSchema.parse(await request.json());
    const passwordError = validatePasswordStrength(body.password);

    if (passwordError) {
      throw new ApiError(400, passwordError);
    }

    const { userId } = await verifyPasswordChangeChallengeToken(body.changeToken);
    const passwordHash = await hashPassword(body.password);

    const user = await prisma.user.findFirst({
      where: { id: userId, isActive: true },
      include: {
        tenant: { select: { id: true, name: true, slug: true } },
        employee: {
          select: { id: true, firstName: true, lastName: true, jobRole: true },
        },
      },
    });

    if (!user) {
      throw new ApiError(404, "User account not found.");
    }

    if (!user.mustChangePassword) {
      throw new ApiError(400, "Password change is not required for this account.");
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        mustChangePassword: false,
        tempPasswordIssuedAt: null,
        lastLoginAt: new Date(),
      },
    });

    const updatedUser = await prisma.user.findFirst({
      where: { id: user.id },
      include: {
        tenant: { select: { id: true, name: true, slug: true } },
        employee: {
          select: { id: true, firstName: true, lastName: true, jobRole: true },
        },
      },
    });

    if (!updatedUser) {
      throw new ApiError(500, "Updated account could not be loaded.");
    }

    if (updatedUser.tenantId) {
      await ensureTenantExists(updatedUser.tenantId);
    }

    const sessionUser = await enrichSessionUser(dbUserToSessionUser(updatedUser));

    if (isMobileClientRequest(request.headers)) {
      assertMobileAppLoginAllowed(sessionUser);
      assertMobileFieldAppAccess(sessionUser);
    }

    const token = await createSessionToken(sessionUser);

    return createAuthenticatedJsonResponse(
      {
        user: sessionUser,
        token,
        tenantId: sessionUser.tenantId,
        message: "Password updated successfully",
      },
      sessionUser,
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
