import { ApiError } from "@/lib/api/errors";
import type { SessionUser, UserRole } from "@/lib/auth/types";

export const MOBILE_CLIENT_HEADER = "x-olog-client";
export const MOBILE_CLIENT_VALUE = "mobile";

/** Roles allowed to sign in to OLOG Connect (field workforce app). */
export const MOBILE_APP_ROLES: UserRole[] = ["EMPLOYEE"];

export const MOBILE_APP_ACCESS_DENIED_MESSAGE =
  "OLOG Connect is for field employees only. Administrators and supervisors should use the web portal.";

export function isMobileClientRequest(
  headers: Headers | { get(name: string): string | null }
): boolean {
  return headers.get(MOBILE_CLIENT_HEADER) === MOBILE_CLIENT_VALUE;
}

export function isMobileAppRole(role: UserRole): boolean {
  return MOBILE_APP_ROLES.includes(role);
}

export function assertMobileAppLoginAllowed(user: SessionUser): void {
  if (!user.tenantId) {
    throw new ApiError(403, MOBILE_APP_ACCESS_DENIED_MESSAGE);
  }

  if (!isMobileAppRole(user.role)) {
    throw new ApiError(403, MOBILE_APP_ACCESS_DENIED_MESSAGE);
  }
}
