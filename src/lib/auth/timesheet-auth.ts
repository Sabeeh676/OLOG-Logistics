import type { UserRole } from "@/lib/auth/types";

export const TIMESHEET_READ_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

export const TIMESHEET_GENERATE_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

export const TIMESHEET_SUBMIT_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

export const TIMESHEET_APPROVE_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
];
