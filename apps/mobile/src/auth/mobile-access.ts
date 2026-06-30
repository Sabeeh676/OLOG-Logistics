import type { SessionUser } from "@/types/api";

export const MOBILE_FIELD_EMPLOYEE_MESSAGE =
  "OLOG Connect is for field employees only. Administrators should use the web portal.";

export function isMobileFieldEmployee(user: SessionUser): boolean {
  return user.role === "EMPLOYEE" && Boolean(user.tenantId);
}

export function assertMobileFieldEmployee(user: SessionUser): void {
  if (!isMobileFieldEmployee(user)) {
    throw new Error(MOBILE_FIELD_EMPLOYEE_MESSAGE);
  }
}
