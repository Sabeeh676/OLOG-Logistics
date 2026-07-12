import { z } from "zod";
import { ApiError, handleApiError } from "@/lib/api/errors";
import { jsonCreated } from "@/lib/api/response";
import { createAuthenticatedJsonResponse } from "@/lib/auth/auth-response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { authenticateUser } from "@/lib/auth/authenticate-user";
import { createMfaChallengeToken } from "@/lib/auth/mfa-challenge";
import { createPasswordChangeChallengeToken } from "@/lib/auth/password-change-challenge";
import {
  assertMobileAppLoginAllowed,
  assertMobileFieldAppAccess,
  isMobileClientRequest,
} from "@/lib/auth/mobile-access";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { createSessionToken } from "@/lib/auth/session";
import { ensureAuthSchema } from "@/lib/db/ensure-auth-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import {
  assertAuthBackoffAllowed,
  clearAuthFailures,
  getClientIp,
  recordAuthFailure,
} from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  let account: string | null = null;

  try {
    await ensureAuthSchema();
    const body = loginSchema.parse(await request.json());
    account = body.email;
    assertAuthBackoffAllowed({ ip, account });

    const auditMeta = getRequestAuditMeta(request);
    let auth;
    try {
      auth = await authenticateUser(body.email, body.password);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        recordAuthFailure({ ip, account });
      }
      throw error;
    }

    if (isMobileClientRequest(request.headers)) {
      assertMobileAppLoginAllowed(auth.sessionUser);
    }

    const sessionUser = await enrichSessionUser(auth.sessionUser);

    if (isMobileClientRequest(request.headers)) {
      assertMobileFieldAppAccess(sessionUser);
    }

    if (auth.mustChangePassword) {
      clearAuthFailures({ ip, account });
      const changeToken = await createPasswordChangeChallengeToken(auth.sessionUser.id);
      return jsonCreated({
        mustChangePassword: true,
        changeToken,
        message: "Set a new password to continue.",
      });
    }

    if (auth.mfaRequired) {
      // Password was correct — clear password-guess backoff; MFA has its own checks.
      clearAuthFailures({ ip, account });
      const challengeToken = await createMfaChallengeToken(auth.sessionUser.id);
      return jsonCreated({
        mfaRequired: true,
        challengeToken,
        message: "Enter the code from your authenticator app.",
      });
    }

    if (sessionUser.tenantId) {
      await ensureTenantExists(sessionUser.tenantId);
    }

    const token = await createSessionToken(sessionUser);
    clearAuthFailures({ ip, account });

    if (sessionUser.tenantId) {
      recordAuditLog({
        tenantId: sessionUser.tenantId,
        userId: sessionUser.id,
        action: AUDIT_ACTIONS.AUTH_LOGIN,
        entityType: AUDIT_ENTITY_TYPES.USER,
        entityId: sessionUser.id,
        ipAndDevice: auditMeta.ipAndDevice,
        afterData: {
          email: sessionUser.email,
          role: sessionUser.role,
          mfa: false,
        },
      });
    }

    return createAuthenticatedJsonResponse(
      {
        user: sessionUser,
        token,
        tenantId: sessionUser.tenantId,
        message: "Authentication successful",
      },
      sessionUser,
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
