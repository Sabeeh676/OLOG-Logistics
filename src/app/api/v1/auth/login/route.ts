import { z } from "zod";
import { handleApiError } from "@/lib/api/errors";
import { jsonCreated } from "@/lib/api/response";
import { createAuthenticatedJsonResponse } from "@/lib/auth/auth-response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { authenticateUser } from "@/lib/auth/authenticate-user";
import { createMfaChallengeToken } from "@/lib/auth/mfa-challenge";
import {
  assertMobileAppLoginAllowed,
  isMobileClientRequest,
} from "@/lib/auth/mobile-access";
import { createSessionToken } from "@/lib/auth/session";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { handleOptionsRequest } from "@/lib/api/handle-options";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

export async function POST(request: Request) {
  try {
    const body = loginSchema.parse(await request.json());
    const auditMeta = getRequestAuditMeta(request);
    const auth = await authenticateUser(body.email, body.password);

    if (isMobileClientRequest(request.headers)) {
      assertMobileAppLoginAllowed(auth.sessionUser);
    }

    if (auth.mfaRequired) {
      const challengeToken = await createMfaChallengeToken(auth.sessionUser.id);
      return jsonCreated({
        mfaRequired: true,
        challengeToken,
        message: "Enter the code from your authenticator app.",
      });
    }

    if (auth.sessionUser.tenantId) {
      await ensureTenantExists(auth.sessionUser.tenantId);
    }

    const token = await createSessionToken(auth.sessionUser);

    if (auth.sessionUser.tenantId) {
      recordAuditLog({
        tenantId: auth.sessionUser.tenantId,
        userId: auth.sessionUser.id,
        action: AUDIT_ACTIONS.AUTH_LOGIN,
        entityType: AUDIT_ENTITY_TYPES.USER,
        entityId: auth.sessionUser.id,
        ipAndDevice: auditMeta.ipAndDevice,
        afterData: {
          email: auth.sessionUser.email,
          role: auth.sessionUser.role,
          mfa: false,
        },
      });
    }

    return createAuthenticatedJsonResponse(
      {
        user: auth.sessionUser,
        token,
        tenantId: auth.sessionUser.tenantId,
        message: "Authentication successful",
      },
      auth.sessionUser,
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
