import type { UserRole } from "@/lib/auth/types";

export const TENANT_SETTINGS_READ_ROLES: UserRole[] = ["COMPANY_ADMIN"];
export const TENANT_SETTINGS_WRITE_ROLES: UserRole[] = ["COMPANY_ADMIN"];

export const LOCATION_READ_ROLES: UserRole[] = ["COMPANY_ADMIN", "SUPERVISOR"];
export const LOCATION_WRITE_ROLES: UserRole[] = ["COMPANY_ADMIN"];
