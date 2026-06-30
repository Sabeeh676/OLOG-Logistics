import { ApiError } from "@/lib/api/errors";
import type { OAuthProvider } from "@/generated/prisma/client";
import { dbUserToSessionUser } from "@/lib/auth/session";
import type { SessionUser } from "@/lib/auth/types";
import { userRequiresMfa } from "@/lib/auth/mfa";
import { createMfaChallengeToken } from "@/lib/auth/mfa-challenge";
import {
  fromOAuthProviderEnum,
  getGoogleOAuthConfig,
  getMicrosoftOAuthConfig,
  getOAuthRedirectUri,
  type OAuthProviderId,
  toOAuthProviderEnum,
} from "@/lib/auth/oauth/config";
import { prisma } from "@/lib/prisma";

export type OAuthProfile = {
  providerUserId: string;
  email: string;
};

async function exchangeGoogleCode(code: string): Promise<OAuthProfile> {
  const config = getGoogleOAuthConfig();
  if (!config) {
    throw new ApiError(503, "Google sign-in is not configured.");
  }

  const body = new URLSearchParams({
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: getOAuthRedirectUri("google"),
    grant_type: "authorization_code",
  });

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!tokenRes.ok) {
    throw new ApiError(401, "Google sign-in failed during token exchange.");
  }

  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new ApiError(401, "Google sign-in did not return an access token.");
  }

  const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });

  if (!profileRes.ok) {
    throw new ApiError(401, "Google sign-in failed while loading profile.");
  }

  const profile = (await profileRes.json()) as {
    sub?: string;
    email?: string;
  };

  if (!profile.sub || !profile.email) {
    throw new ApiError(401, "Google account email is required.");
  }

  return {
    providerUserId: profile.sub,
    email: profile.email.trim().toLowerCase(),
  };
}

async function exchangeMicrosoftCode(code: string): Promise<OAuthProfile> {
  const config = getMicrosoftOAuthConfig();
  if (!config) {
    throw new ApiError(503, "Microsoft sign-in is not configured.");
  }

  const tokenUrl = `https://login.microsoftonline.com/${config.tenantId}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: getOAuthRedirectUri("microsoft"),
    grant_type: "authorization_code",
    scope: "openid profile email User.Read",
  });

  const tokenRes = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!tokenRes.ok) {
    throw new ApiError(401, "Microsoft sign-in failed during token exchange.");
  }

  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new ApiError(401, "Microsoft sign-in did not return an access token.");
  }

  const profileRes = await fetch("https://graph.microsoft.com/v1.0/me", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });

  if (!profileRes.ok) {
    throw new ApiError(401, "Microsoft sign-in failed while loading profile.");
  }

  const profile = (await profileRes.json()) as {
    id?: string;
    mail?: string | null;
    userPrincipalName?: string;
  };

  const email = (profile.mail ?? profile.userPrincipalName)?.trim().toLowerCase();
  if (!profile.id || !email) {
    throw new ApiError(401, "Microsoft account email is required.");
  }

  return {
    providerUserId: profile.id,
    email,
  };
}

export async function exchangeOAuthCode(
  provider: OAuthProviderId,
  code: string
): Promise<OAuthProfile> {
  if (provider === "google") {
    return exchangeGoogleCode(code);
  }
  return exchangeMicrosoftCode(code);
}

export function buildGoogleAuthorizeUrl(state: string): string {
  const config = getGoogleOAuthConfig();
  if (!config) {
    throw new ApiError(503, "Google sign-in is not configured.");
  }

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: getOAuthRedirectUri("google"),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function buildMicrosoftAuthorizeUrl(state: string): string {
  const config = getMicrosoftOAuthConfig();
  if (!config) {
    throw new ApiError(503, "Microsoft sign-in is not configured.");
  }

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: getOAuthRedirectUri("microsoft"),
    response_type: "code",
    scope: "openid profile email User.Read offline_access",
    state,
    response_mode: "query",
  });

  return `https://login.microsoftonline.com/${config.tenantId}/oauth2/v2.0/authorize?${params.toString()}`;
}

type OAuthUserRow = {
  id: string;
  tenantId: string;
  email: string;
  role: SessionUser["role"];
  isActive: boolean;
  mfaEnabled: boolean;
  mfaVerifiedAt: Date | null;
  twoFactorSecret: string | null;
  tenant: { id: string; name: string; slug: string } | null;
  employee: { firstName: string; lastName: string } | null;
};

async function isProviderEnabledForTenant(
  tenantId: string,
  provider: OAuthProvider
): Promise<boolean> {
  const settings = await prisma.tenantSetting.findUnique({
    where: { tenantId },
    select: { ssoGoogleEnabled: true, ssoMicrosoftEnabled: true },
  });

  if (!settings) return true;

  return provider === "GOOGLE"
    ? settings.ssoGoogleEnabled
    : settings.ssoMicrosoftEnabled;
}

export async function resolveOAuthLogin(
  provider: OAuthProviderId,
  profile: OAuthProfile
): Promise<
  | { kind: "session"; sessionUser: SessionUser }
  | { kind: "mfa"; challengeToken: string; email: string }
> {
  const providerEnum = toOAuthProviderEnum(provider);

  const linked = await prisma.userOAuthIdentity.findUnique({
    where: {
      provider_providerUserId: {
        provider: providerEnum,
        providerUserId: profile.providerUserId,
      },
    },
    include: {
      user: {
        select: {
          id: true,
          tenantId: true,
          email: true,
          role: true,
          isActive: true,
          mfaEnabled: true,
          mfaVerifiedAt: true,
          twoFactorSecret: true,
          tenant: { select: { id: true, name: true, slug: true } },
          employee: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });

  let user: OAuthUserRow | null = linked?.user as OAuthUserRow | null;

  if (!user) {
    const candidates = await prisma.user.findMany({
      where: {
        email: { equals: profile.email, mode: "insensitive" },
        isActive: true,
      },
      select: {
        id: true,
        tenantId: true,
        email: true,
        role: true,
        isActive: true,
        mfaEnabled: true,
        mfaVerifiedAt: true,
        twoFactorSecret: true,
        tenant: { select: { id: true, name: true, slug: true } },
        employee: { select: { firstName: true, lastName: true } },
      },
    });

    if (candidates.length === 0) {
      throw new ApiError(
        403,
        "No invited OLOG account matches this email. Ask your administrator for a portal invite."
      );
    }

    if (candidates.length > 1) {
      throw new ApiError(
        409,
        "This email exists in multiple companies. Sign in with email and password, or contact support."
      );
    }

    user = candidates[0] as OAuthUserRow;
  }

  if (!user.isActive) {
    throw new ApiError(403, "This account is inactive.");
  }

  const enabled = await isProviderEnabledForTenant(user.tenantId, providerEnum);
  if (!enabled) {
    throw new ApiError(403, `${fromOAuthProviderEnum(providerEnum)} sign-in is disabled for this company.`);
  }

  await prisma.userOAuthIdentity.upsert({
    where: {
      userId_provider: {
        userId: user.id,
        provider: providerEnum,
      },
    },
    create: {
      tenantId: user.tenantId,
      userId: user.id,
      provider: providerEnum,
      providerUserId: profile.providerUserId,
      email: profile.email,
    },
    update: {
      providerUserId: profile.providerUserId,
      email: profile.email,
    },
  });

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const sessionUser = dbUserToSessionUser(user);

  if (userRequiresMfa(user)) {
    const challengeToken = await createMfaChallengeToken(user.id);
    return { kind: "mfa", challengeToken, email: user.email };
  }

  return { kind: "session", sessionUser };
}
