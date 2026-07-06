import { SignJWT, jwtVerify } from "jose";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";

const JWT_ISSUER = "olog-logistics";
const JWT_AUDIENCE = "olog-password-change";
const CHALLENGE_TTL = "15m";

function getSecretKey(): Uint8Array {
  const secret = env.auth.jwtSecret || "olog-dev-secret-change-in-production";
  return new TextEncoder().encode(secret);
}

export async function createPasswordChangeChallengeToken(
  userId: string
): Promise<string> {
  return new SignJWT({ purpose: "password_change_required" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setExpirationTime(CHALLENGE_TTL)
    .sign(getSecretKey());
}

export async function verifyPasswordChangeChallengeToken(
  token: string
): Promise<{ userId: string }> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });

    if (payload.purpose !== "password_change_required" || !payload.sub) {
      throw new ApiError(401, "Invalid password change challenge.");
    }

    return { userId: payload.sub };
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(
      401,
      "Password change session expired. Sign in again with your temporary password."
    );
  }
}
