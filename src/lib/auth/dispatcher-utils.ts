import type { SessionUser, UserRole } from "@/lib/auth/types";

export type SchedulableJobRoleSlug = "DRIVER" | "LEAD_DRIVER" | "DISPATCHER";

const COORDINATOR_PORTAL_ROLES: UserRole[] = ["COMPANY_ADMIN", "SUPERVISOR"];

export function isDispatcherJobRole(
  jobRole: SchedulableJobRoleSlug | string | null | undefined
): jobRole is "DISPATCHER" {
  return jobRole === "DISPATCHER";
}

export function isCoordinatorPortalRole(role: UserRole): boolean {
  return COORDINATOR_PORTAL_ROLES.includes(role);
}

export function isCoordinatorUser(user: SessionUser): boolean {
  return isCoordinatorPortalRole(user.role) || isDispatcherJobRole(user.jobRole);
}
