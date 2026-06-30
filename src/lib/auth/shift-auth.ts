import type { UserRole } from "@/lib/auth/types";

/** Roles allowed to read shift schedules (admin/supervisor board). */
export const SHIFT_READ_ROLES: UserRole[] = ["COMPANY_ADMIN", "SUPERVISOR"];

/** Roles allowed to read their own assigned shifts. */
export const SHIFT_SELF_READ_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

/** Roles allowed to create, assign, and publish shifts. */
export const SHIFT_WRITE_ROLES: UserRole[] = ["COMPANY_ADMIN", "SUPERVISOR"];
