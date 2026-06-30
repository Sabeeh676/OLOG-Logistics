import type { UserRole } from "@/lib/auth/types";

/** Roles allowed to preview and export payroll CSV. */
export const PAYROLL_EXPORT_ROLES: UserRole[] = ["COMPANY_ADMIN"];
