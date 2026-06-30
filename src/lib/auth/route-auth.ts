import type { UserRole } from "@/lib/auth/types";

/** Roles allowed to read dispatch routes. */
export const ROUTE_READ_ROLES: UserRole[] = ["COMPANY_ADMIN", "SUPERVISOR"];

/** Roles allowed to create, assign, and deploy routes. */
export const ROUTE_WRITE_ROLES: UserRole[] = ["COMPANY_ADMIN", "SUPERVISOR"];
