import * as WebBrowser from "expo-web-browser";
import { API_URL } from "@/config";
import { apiRequest } from "@/api/client";
import { assertMobileFieldEmployee } from "@/auth/mobile-access";
import { hasMobileAppAccess } from "@/auth/permissions";
import type { SessionUser } from "@/types/api";

WebBrowser.maybeCompleteAuthSession();

export const MOBILE_OAUTH_CALLBACK_URL = "olog-field://oauth/callback";

export type OAuthProviderId = "google" | "microsoft";

export type OAuthProviderInfo = {
  id: OAuthProviderId;
  label: string;
};

export type MobileOAuthResult =
  | {
      kind: "session";
      token: string;
      tenantId: string;
      user: SessionUser;
    }
  | {
      kind: "mfa";
      challengeToken: string;
      email: string;
    };

function parseCallbackUrl(callbackUrl: string): URL {
  return new URL(callbackUrl.replace("olog-field://", "https://olog-field/"));
}

export async function fetchOAuthProviders(): Promise<OAuthProviderInfo[]> {
  const data = await apiRequest<{ providers: OAuthProviderInfo[] }>(
    "/api/v1/auth/oauth/providers"
  );
  return data.providers ?? [];
}

export async function signInWithOAuth(
  provider: OAuthProviderId
): Promise<MobileOAuthResult> {
  const authUrl = `${API_URL}/api/v1/auth/oauth/${provider}?platform=mobile`;

  const result = await WebBrowser.openAuthSessionAsync(
    authUrl,
    MOBILE_OAUTH_CALLBACK_URL
  );

  if (result.type === "cancel" || result.type === "dismiss") {
    throw new Error("Sign-in was cancelled.");
  }

  if (result.type !== "success" || !result.url) {
    throw new Error("Sign-in did not complete. Please try again.");
  }

  const callback = parseCallbackUrl(result.url);
  const error = callback.searchParams.get("error");
  if (error) {
    throw new Error(error);
  }

  const mfaChallenge = callback.searchParams.get("mfa_challenge");
  const email = callback.searchParams.get("email");
  if (mfaChallenge) {
    return {
      kind: "mfa",
      challengeToken: mfaChallenge,
      email: email ?? "",
    };
  }

  const token = callback.searchParams.get("token");
  const tenantId = callback.searchParams.get("tenant_id");
  if (!token || !tenantId) {
    throw new Error("Sign-in succeeded but no session was returned.");
  }

  const me = await apiRequest<{
    user: SessionUser;
  }>("/api/v1/auth/me", { token, tenantId });

  assertMobileFieldEmployee(me.user);

  if (me.user.permissions && !hasMobileAppAccess(me.user.permissions)) {
    throw new Error(
      "Your account does not have mobile field access. Ask your administrator to assign Driver or Dispatcher workforce roles."
    );
  }

  return {
    kind: "session",
    token,
    tenantId,
    user: me.user,
  };
}
