import type { UserRole } from "@/lib/auth/types";

/** Roles that can punch their own timecard. */
export const ATTENDANCE_PUNCH_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

/** Roles that can view team attendance (future supervisor views). */
export const ATTENDANCE_READ_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];
