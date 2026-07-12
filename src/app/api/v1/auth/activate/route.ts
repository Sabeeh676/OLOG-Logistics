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
import {
  assertAuthBackoffAllowed,
  clearAuthFailures,
  getClientIp,
  recordAuthFailure,
} from "@/lib/rate-limit";

export async function GET(request: Request) {
  const ip = getClientIp(request);

  try {
    assertAuthBackoffAllowed({ ip });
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
  const ip = getClientIp(request);

  try {
    assertAuthBackoffAllowed({ ip });
    const body = activateSchema.parse(await request.json());
    const passwordError = validatePasswordStrength(body.password);

    if (passwordError) {
      throw new ApiError(400, passwordError);
    }

    const passwordHash = await hashPassword(body.password);
    let user;
    try {
      user = await activateUserWithToken(body.token, passwordHash);
    } catch (error) {
      recordAuthFailure({ ip, account: `activate:${body.token.slice(0, 12)}` });
      throw error;
    }

    if (user.tenantId) {
      await ensureTenantExists(user.tenantId);
    }

    const sessionUser = dbUserToSessionUser(user);
    clearAuthFailures({ ip });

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
