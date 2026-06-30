import type { UserRole } from "@/lib/auth/types";

export const HR_READ_ROLES: UserRole[] = ["COMPANY_ADMIN", "SUPERVISOR"];

export const HR_WRITE_ROLES: UserRole[] = ["COMPANY_ADMIN"];

export const ONBOARDING_SELF_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];
