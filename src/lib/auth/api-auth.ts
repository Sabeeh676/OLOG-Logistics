import { headers } from "next/headers";
import { ApiError } from "@/lib/api/errors";
import {
  getSessionFromCookies,
  readBearerToken,
  verifySessionToken,
} from "@/lib/auth/session";
import type { AuthSession } from "@/lib/auth/types";
import type { UserRole } from "@/lib/auth/types";

/** Resolves session from Bearer token (mobile) or HTTP-only cookie (web). */
export async function getSessionForApi(): Promise<AuthSession | null> {
  const headerStore = await headers();
  const bearerToken = readBearerToken(headerStore.get("authorization"));
  if (bearerToken) {
    return verifySessionToken(bearerToken);
  }

  return getSessionFromCookies();
}

export async function requireApiSession() {
  const session = await getSessionForApi();
  if (!session) {
    throw new ApiError(401, "Authentication required");
  }
  return session;
}

export async function requireApiRoles(allowedRoles: UserRole[]) {
  const session = await requireApiSession();
  if (!allowedRoles.includes(session.user.role)) {
    throw new ApiError(403, "You do not have permission for this action");
  }
  return session;
}

/** Roles allowed to read employee records. */
export const EMPLOYEE_READ_ROLES: UserRole[] = ["COMPANY_ADMIN", "SUPERVISOR"];

/** Roles allowed to create/update/deactivate employees. */
export const EMPLOYEE_WRITE_ROLES: UserRole[] = ["COMPANY_ADMIN"];
