import type { UserRole } from "@/lib/auth/types";

export const TASK_READ_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

export const TASK_MANAGE_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
];

export const TASK_UPDATE_OWN_ROLES: UserRole[] = [
  "SUPERVISOR",
  "EMPLOYEE",
];
