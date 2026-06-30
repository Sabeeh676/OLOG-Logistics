import type { UserRole } from "@/lib/auth/types";

/** Roles allowed to read fleet records. */
export const VEHICLE_READ_ROLES: UserRole[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

/** Roles allowed to create/update/deactivate vehicles. */
export const VEHICLE_WRITE_ROLES: UserRole[] = ["COMPANY_ADMIN"];
