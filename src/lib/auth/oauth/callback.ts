import { NextResponse } from "next/server";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import {
  CSRF_COOKIE,
  SESSION_COOKIE,
  TENANT_COOKIE,
} from "@/lib/auth/constants";
import { csrfCookieOptions, generateCsrfToken } from "@/lib/auth/csrf";
import {
  assertMobileAppLoginAllowed,
  assertMobileFieldAppAccess,
  MOBILE_APP_ACCESS_DENIED_MESSAGE,
} from "@/lib/auth/mobile-access";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import type { OAuthProviderId } from "@/lib/auth/oauth/config";
import { getMobileOAuthCallbackUrl } from "@/lib/auth/oauth/config";
import {
  exchangeOAuthCode,
  resolveOAuthLogin,
} from "@/lib/auth/oauth/service";
import { verifyOAuthState } from "@/lib/auth/oauth/state";
import {
  createSessionToken,
  sessionCookieOptions,
} from "@/lib/auth/session";
import { env } from "@/lib/env";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

function loginRedirect(path: string, params: Record<string, string>) {
  const url = new URL(path, env.app.url);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return NextResponse.redirect(url);
}

function mobileOAuthRedirect(params: Record<string, string>) {
  const url = new URL(getMobileOAuthCallbackUrl());
  for (const [key, value] of Object.entries(params)) {
    if (value) {
      url.searchParams.set(key, value);
    }
  }
  return NextResponse.redirect(url.toString());
}

function applySessionToResponse(
  response: NextResponse,
  user: { tenantId: string | null },
  token: string,
  csrfToken: string
) {
  const maxAge = env.auth.sessionTimeoutMinutes * 60;
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
  response.cookies.set(CSRF_COOKIE, csrfToken, csrfCookieOptions(maxAge));

  if (user.tenantId) {
    response.cookies.set(
      TENANT_COOKIE,
      user.tenantId,
      sessionCookieOptions(maxAge)
    );
  } else {
    response.cookies.delete(TENANT_COOKIE);
  }
}

export async function handleOAuthCallback(
  request: Request,
  provider: OAuthProviderId
): Promise<NextResponse> {
  const url = new URL(request.url);
  const oauthError =
    url.searchParams.get("error_description") ?? url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  if (oauthError) {
    const message = "Sign-in was cancelled or denied.";
    if (state) {
      try {
        const statePayload = await verifyOAuthState(state, provider);
        if (statePayload.platform === "mobile") {
          return mobileOAuthRedirect({ error: message });
        }
      } catch {
        // Fall through to web login redirect.
      }
    }
    return loginRedirect("/login", { error: message });
  }

  if (!code || !state) {
    return loginRedirect("/login", {
      error: "Incomplete sign-in response. Please try again.",
    });
  }

  try {
    const statePayload = await verifyOAuthState(state, provider);
    const isMobile = statePayload.platform === "mobile";
    const profile = await exchangeOAuthCode(provider, code);
    const result = await resolveOAuthLogin(provider, profile);

    if (result.kind === "mfa") {
      if (isMobile) {
        return mobileOAuthRedirect({
          mfa_challenge: result.challengeToken,
          email: result.email,
        });
      }
      return loginRedirect("/login", {
        mfa_challenge: result.challengeToken,
        email: result.email,
        redirect: statePayload.redirect,
      });
    }

    if (result.sessionUser.tenantId) {
      await ensureTenantExists(result.sessionUser.tenantId);
    }

    const token = await createSessionToken(result.sessionUser);

    if (isMobile) {
      if (!result.sessionUser.tenantId) {
        return mobileOAuthRedirect({
          error: MOBILE_APP_ACCESS_DENIED_MESSAGE,
        });
      }

      try {
        const enrichedUser = await enrichSessionUser(result.sessionUser);
        assertMobileAppLoginAllowed(enrichedUser);
        assertMobileFieldAppAccess(enrichedUser);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : MOBILE_APP_ACCESS_DENIED_MESSAGE;
        return mobileOAuthRedirect({ error: message });
      }

      if (result.sessionUser.tenantId) {
        const auditMeta = getRequestAuditMeta(request);
        recordAuditLog({
          tenantId: result.sessionUser.tenantId,
          userId: result.sessionUser.id,
          action: AUDIT_ACTIONS.AUTH_LOGIN,
          entityType: AUDIT_ENTITY_TYPES.USER,
          entityId: result.sessionUser.id,
          ipAndDevice: auditMeta.ipAndDevice,
          afterData: {
            email: result.sessionUser.email,
            role: result.sessionUser.role,
            method: `${provider}-mobile`,
            mfa: false,
          },
        });
      }

      return mobileOAuthRedirect({
        token,
        tenant_id: result.sessionUser.tenantId,
      });
    }

    const response = NextResponse.redirect(
      new URL(statePayload.redirect, env.app.url)
    );
    const csrfToken = generateCsrfToken();
    applySessionToResponse(response, result.sessionUser, token, csrfToken);

    if (result.sessionUser.tenantId) {
      const auditMeta = getRequestAuditMeta(request);
      recordAuditLog({
        tenantId: result.sessionUser.tenantId,
        userId: result.sessionUser.id,
        action: AUDIT_ACTIONS.AUTH_LOGIN,
        entityType: AUDIT_ENTITY_TYPES.USER,
        entityId: result.sessionUser.id,
        ipAndDevice: auditMeta.ipAndDevice,
        afterData: {
          email: result.sessionUser.email,
          role: result.sessionUser.role,
          method: provider,
          mfa: false,
        },
      });
    }

    return response;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Sign-in failed. Please try again.";

    if (state) {
      try {
        const statePayload = await verifyOAuthState(state, provider);
        if (statePayload.platform === "mobile") {
          return mobileOAuthRedirect({ error: message });
        }
      } catch {
        // Fall through to web login redirect.
      }
    }

    return loginRedirect("/login", { error: message });
  }
}
