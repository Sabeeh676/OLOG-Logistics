import type { UserRole } from "@/lib/auth/types";

export const MARKETPLACE_READ_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

export const MARKETPLACE_WRITE_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

/** Roles that may claim open shifts (not company admins — they assign directly). */
export const MARKETPLACE_CLAIM_ROLES: UserRole[] = ["SUPERVISOR", "EMPLOYEE"];

export const MARKETPLACE_APPROVE_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
];
