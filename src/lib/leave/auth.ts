import type { UserRole } from "@/lib/auth/types";

export const LEAVE_READ_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

export const LEAVE_SUBMIT_ROLES: UserRole[] = [
  "SUPERVISOR",
  "EMPLOYEE",
];

export const LEAVE_APPROVE_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
];
