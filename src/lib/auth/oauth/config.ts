import type { OAuthProvider } from "@/generated/prisma/client";
import { env } from "@/lib/env";

export type OAuthProviderId = "google" | "microsoft";

export function toOAuthProviderEnum(id: OAuthProviderId): OAuthProvider {
  return id === "google" ? "GOOGLE" : "MICROSOFT";
}

export function fromOAuthProviderEnum(provider: OAuthProvider): OAuthProviderId {
  return provider === "GOOGLE" ? "google" : "microsoft";
}

export type OAuthProviderConfig = {
  id: OAuthProviderId;
  label: string;
  enabled: boolean;
};

export function getGoogleOAuthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function getMicrosoftOAuthConfig() {
  const clientId = process.env.AZURE_AD_CLIENT_ID?.trim();
  const clientSecret = process.env.AZURE_AD_CLIENT_SECRET?.trim();
  const tenantId = process.env.AZURE_AD_TENANT_ID?.trim() || "common";
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret, tenantId };
}

export function getOAuthRedirectUri(provider: OAuthProviderId): string {
  const base = env.app.url.replace(/\/$/, "");
  return `${base}/api/v1/auth/oauth/${provider}/callback`;
}

export function getMobileOAuthCallbackUrl(): string {
  const scheme = process.env.MOBILE_OAUTH_REDIRECT_SCHEME?.trim() || "olog-field";
  return `${scheme}://oauth/callback`;
}

export function listConfiguredOAuthProviders(): OAuthProviderConfig[] {
  return [
    {
      id: "google",
      label: "Google",
      enabled: Boolean(getGoogleOAuthConfig()),
    },
    {
      id: "microsoft",
      label: "Microsoft",
      enabled: Boolean(getMicrosoftOAuthConfig()),
    },
  ];
}

export function isOAuthProviderConfigured(id: OAuthProviderId): boolean {
  return listConfiguredOAuthProviders().some(
    (provider) => provider.id === id && provider.enabled
  );
}
