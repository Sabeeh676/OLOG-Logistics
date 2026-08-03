import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import {
  MOCK_TENANTS,
  SESSION_COOKIE,
  TENANT_COOKIE,
  CSRF_COOKIE,
  type MockUser,
} from "@/lib/auth/constants";
import { generateCsrfToken, csrfCookieOptions } from "@/lib/auth/csrf";
import type { AuthSession, SessionUser } from "@/lib/auth/types";
import { env } from "@/lib/env";

const JWT_ISSUER = "olog-logistics";
const JWT_AUDIENCE = "olog-saas";

function getSecretKey(): Uint8Array {
  const secret = env.auth.jwtSecret || "olog-dev-secret-change-in-production";
  return new TextEncoder().encode(secret);
}

export function mockUserToSessionUser(user: MockUser): SessionUser {
  const tenant = MOCK_TENANTS.find((t) => t.id === user.tenantId);
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    tenantId: user.tenantId,
    tenantName: tenant?.name ?? null,
  };
}

export function dbUserToSessionUser(user: {
  id: string;
  email: string;
  role: SessionUser["role"];
  tenantId: string | null;
  tenant: { name: string } | null;
  employee: {
    id?: string;
    firstName: string;
    lastName: string;
    jobRole?: SessionUser["jobRole"];
  } | null;
}): SessionUser {
  const name = user.employee
    ? `${user.employee.firstName} ${user.employee.lastName}`.trim()
    : user.email.split("@")[0]?.replace(/[._]/g, " ") ?? user.email;

  return {
    id: user.id,
    email: user.email,
    name,
    role: user.role,
    tenantId: user.tenantId,
    tenantName: user.tenant?.name ?? null,
    employeeId: user.employee?.id ?? null,
    jobRole: user.employee?.jobRole ?? null,
  };
}

export async function createSessionToken(
  user: SessionUser,
  lastActivityAt = Date.now()
): Promise<string> {
  const expiresAt = Date.now() + env.auth.sessionTimeoutMinutes * 60 * 1000;

  return new SignJWT({ user, expiresAt, lastActivityAt })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setExpirationTime(`${env.auth.sessionTimeoutMinutes}m`)
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<AuthSession | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });

    const user = payload.user as SessionUser;
    const expiresAt = payload.expiresAt as number;
    const lastActivityAt =
      (payload.lastActivityAt as number | undefined) ?? expiresAt;

    if (!user?.id || !user?.role) return null;

    const idleLimitMs = env.auth.sessionIdleTimeoutMinutes * 60 * 1000;
    if (Date.now() - lastActivityAt > idleLimitMs) {
      return null;
    }

    if (expiresAt < Date.now()) {
      return null;
    }

    return { user, expiresAt, lastActivityAt };
  } catch {
    return null;
  }
}

export async function getSessionFromCookies(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function readBearerToken(
  authorizationHeader: string | null
): string | null {
  if (!authorizationHeader?.startsWith("Bearer ")) {
    return null;
  }

  const token = authorizationHeader.slice("Bearer ".length).trim();
  return token || null;
}

export async function getSessionFromRequest(
  request: NextRequest
): Promise<AuthSession | null> {
  const bearerToken = readBearerToken(request.headers.get("authorization"));
  if (bearerToken) {
    return verifySessionToken(bearerToken);
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

function shouldUseSecureCookies(): boolean {
  const appUrl = process.env.APP_URL ?? "";
  if (appUrl.startsWith("http://")) {
    return false;
  }
  return process.env.NODE_ENV === "production";
}

export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: shouldUseSecureCookies(),
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export async function setSessionCookies(user: SessionUser): Promise<string> {
  const cookieStore = await cookies();
  const maxAge = env.auth.sessionTimeoutMinutes * 60;
  const token = await createSessionToken(user);
  const csrfToken = generateCsrfToken();

  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
  cookieStore.set(CSRF_COOKIE, csrfToken, csrfCookieOptions(maxAge));

  if (user.tenantId) {
    cookieStore.set(TENANT_COOKIE, user.tenantId, sessionCookieOptions(maxAge));
  } else {
    cookieStore.delete(TENANT_COOKIE);
  }

  return token;
}

export async function clearSessionCookies(): Promise<void> {
  const cookieStore = await cookies();
  const secure = shouldUseSecureCookies();
  const expiredSession = {
    ...sessionCookieOptions(0),
    maxAge: 0,
    expires: new Date(0),
  };
  const expiredCsrf = {
    ...csrfCookieOptions(0),
    maxAge: 0,
    expires: new Date(0),
  };

  cookieStore.set(SESSION_COOKIE, "", { ...expiredSession, secure });
  cookieStore.set(TENANT_COOKIE, "", { ...expiredSession, secure });
  cookieStore.set(CSRF_COOKIE, "", { ...expiredCsrf, secure });
}

export function resolveEffectiveTenantId(
  session: AuthSession | null,
  headerTenantId: string | null,
  cookieTenantId: string | null
): string | null {
  if (session?.user.role === "SYSTEM_ADMIN") {
    return headerTenantId ?? cookieTenantId ?? session.user.tenantId;
  }
  return session?.user.tenantId ?? headerTenantId ?? cookieTenantId;
}

export async function touchSession(
  session: AuthSession,
  existingCsrfToken?: string | null
): Promise<{ token: string; csrfToken: string } | null> {
  const idleLimitMs = env.auth.sessionIdleTimeoutMinutes * 60 * 1000;
  const now = Date.now();

  if (now - session.lastActivityAt > idleLimitMs) {
    return null;
  }

  if (session.expiresAt < now) {
    return null;
  }

  const token = await createSessionToken(session.user, now);
  const csrfToken =
    existingCsrfToken && existingCsrfToken.length > 0
      ? existingCsrfToken
      : generateCsrfToken();
  return { token, csrfToken };
}

export function applySessionCookiesToResponse(
  response: NextResponse,
  tokens: { token: string; csrfToken: string },
  tenantId?: string | null
): void {
  const maxAge = env.auth.sessionTimeoutMinutes * 60;
  response.cookies.set(SESSION_COOKIE, tokens.token, sessionCookieOptions(maxAge));
  response.cookies.set(
    CSRF_COOKIE,
    tokens.csrfToken,
    csrfCookieOptions(maxAge)
  );

  // Keep tenant cookie in sync with session refresh so it does not expire mid-session.
  if (tenantId) {
    response.cookies.set(TENANT_COOKIE, tenantId, sessionCookieOptions(maxAge));
  }
}

export function clearSessionOnResponse(response: NextResponse): void {
  const secure = shouldUseSecureCookies();
  const expiredSession = {
    ...sessionCookieOptions(0),
    maxAge: 0,
    expires: new Date(0),
  };
  const expiredCsrf = {
    ...csrfCookieOptions(0),
    maxAge: 0,
    expires: new Date(0),
  };

  response.cookies.set(SESSION_COOKIE, "", { ...expiredSession, secure });
  response.cookies.set(TENANT_COOKIE, "", { ...expiredSession, secure });
  response.cookies.set(CSRF_COOKIE, "", { ...expiredCsrf, secure });
}

/** Writes a fresh auth session onto an API/page response (reliable on Netlify/serverless). */
export async function applyFullSessionToResponse(
  response: NextResponse,
  user: SessionUser
): Promise<void> {
  const maxAge = env.auth.sessionTimeoutMinutes * 60;
  const token = await createSessionToken(user);
  const csrfToken = generateCsrfToken();
  const secure = shouldUseSecureCookies();

  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
  response.cookies.set(CSRF_COOKIE, csrfToken, csrfCookieOptions(maxAge));

  if (user.tenantId) {
    response.cookies.set(TENANT_COOKIE, user.tenantId, sessionCookieOptions(maxAge));
  } else {
    response.cookies.set(TENANT_COOKIE, "", {
      ...sessionCookieOptions(0),
      maxAge: 0,
      expires: new Date(0),
      secure,
    });
  }
}
