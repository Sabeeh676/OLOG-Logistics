import type { UserRole } from "@/lib/auth/types";

export const COMMUNICATIONS_READ_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

export const COMMUNICATIONS_WRITE_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

export const ANNOUNCEMENT_POST_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
];
