import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { loadSessionUserById } from "@/lib/auth/authenticate-user";
import { verifyMfaForLogin } from "@/lib/auth/mfa";
import { verifyMfaChallengeToken } from "@/lib/auth/mfa-challenge";
import {
  assertMobileAppLoginAllowed,
  assertMobileFieldAppAccess,
  isMobileClientRequest,
} from "@/lib/auth/mobile-access";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { setSessionCookies } from "@/lib/auth/session";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { mfaVerifyLoginSchema } from "@/lib/validations/auth";
import {
  assertAuthBackoffAllowed,
  clearAuthFailures,
  getClientIp,
  recordAuthFailure,
} from "@/lib/rate-limit";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  let account: string | null = null;

  try {
    const body = mfaVerifyLoginSchema.parse(await request.json());
    const auditMeta = getRequestAuditMeta(request);
    const { userId } = await verifyMfaChallengeToken(body.challengeToken);
    account = `mfa:${userId}`;
    assertAuthBackoffAllowed({ ip, account });

    const valid = await verifyMfaForLogin(userId, body.code);
    if (!valid) {
      recordAuthFailure({ ip, account });
      throw new ApiError(401, "Invalid authenticator or backup code.");
    }

    const sessionUser = await loadSessionUserById(userId);
    if (!sessionUser) {
      recordAuthFailure({ ip, account });
      throw new ApiError(401, "Account is not available.");
    }

    if (isMobileClientRequest(request.headers)) {
      assertMobileAppLoginAllowed(sessionUser);
    }

    const enrichedUser = await enrichSessionUser(sessionUser);

    if (isMobileClientRequest(request.headers)) {
      assertMobileFieldAppAccess(enrichedUser);
    }

    if (enrichedUser.tenantId) {
      await ensureTenantExists(enrichedUser.tenantId);
    }

    const token = await setSessionCookies(enrichedUser);
    clearAuthFailures({ ip, account });

    if (enrichedUser.tenantId) {
      recordAuditLog({
        tenantId: enrichedUser.tenantId,
        userId: enrichedUser.id,
        action: AUDIT_ACTIONS.AUTH_LOGIN,
        entityType: AUDIT_ENTITY_TYPES.USER,
        entityId: enrichedUser.id,
        ipAndDevice: auditMeta.ipAndDevice,
        afterData: {
          email: enrichedUser.email,
          role: enrichedUser.role,
          mfa: true,
        },
      });
    }

    return jsonCreated({
      user: enrichedUser,
      token,
      tenantId: enrichedUser.tenantId,
      message: "Authentication successful",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
