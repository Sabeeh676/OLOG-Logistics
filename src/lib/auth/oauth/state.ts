import { SignJWT, jwtVerify } from "jose";
import { env } from "@/lib/env";
import type { OAuthProviderId } from "@/lib/auth/oauth/config";

type OAuthStatePayload = {
  provider: OAuthProviderId;
  redirect: string;
  nonce: string;
  platform?: "web" | "mobile";
};

function getStateKey(): Uint8Array {
  const secret = env.auth.jwtSecret || "olog-dev-secret-change-in-production";
  return new TextEncoder().encode(secret);
}

export async function createOAuthState(input: {
  provider: OAuthProviderId;
  redirect?: string;
  platform?: "web" | "mobile";
}): Promise<string> {
  const nonce = crypto.randomUUID();
  const redirect = input.redirect?.startsWith("/") ? input.redirect : "/dashboard";

  return new SignJWT({
    provider: input.provider,
    redirect,
    nonce,
    platform: input.platform ?? "web",
  } satisfies OAuthStatePayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(getStateKey());
}

export async function verifyOAuthState(
  state: string,
  expectedProvider: OAuthProviderId
): Promise<OAuthStatePayload> {
  const { payload } = await jwtVerify(state, getStateKey(), {
    algorithms: ["HS256"],
  });

  const data = payload as OAuthStatePayload;
  if (data.provider !== expectedProvider || !data.nonce) {
    throw new Error("Invalid OAuth state.");
  }

  return data;
}
