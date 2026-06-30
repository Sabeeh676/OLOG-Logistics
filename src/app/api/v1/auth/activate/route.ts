import { z } from "zod";
import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { createAuthenticatedJsonResponse } from "@/lib/auth/auth-response";
import { hashPassword, validatePasswordStrength } from "@/lib/auth/password";
import { dbUserToSessionUser } from "@/lib/auth/session";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import {
  activateUserWithToken,
  validateInvitationToken,
} from "@/lib/users/invitations";

import { activateSchema } from "@/lib/validations/auth";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get("token");

    if (!token) {
      return jsonOk({ valid: false, error: "Missing activation token." });
    }

    const preview = await validateInvitationToken(token);
    return jsonOk({ valid: true, ...preview });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = activateSchema.parse(await request.json());
    const passwordError = validatePasswordStrength(body.password);

    if (passwordError) {
      throw new ApiError(400, passwordError);
    }

    const passwordHash = await hashPassword(body.password);
    const user = await activateUserWithToken(body.token, passwordHash);

    if (user.tenantId) {
      await ensureTenantExists(user.tenantId);
    }

    const sessionUser = dbUserToSessionUser(user);

    return createAuthenticatedJsonResponse(
      {
        user: sessionUser,
        message: "Account activated successfully",
      },
      sessionUser,
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
