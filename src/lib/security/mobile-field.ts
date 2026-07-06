import type { SessionUser } from "@/lib/auth/types";
import {
  hasPermission,
  type SecurityPermission,
  type SecurityPermissionMap,
} from "@/lib/security/permissions";

/** Permissions that unlock OLOG Connect (field app) features. */
export const MOBILE_FIELD_PERMISSIONS: SecurityPermission[] = [
  "field.schedule",
  "field.timecard",
  "field.inspections",
  "field.marketplace",
  "field.leave",
  "field.onboarding",
  "communications.participate",
];

/** Coordinator tools exposed in the mobile app for dispatchers. */
export const MOBILE_COORDINATOR_PERMISSIONS: SecurityPermission[] = [
  "dispatch.manage",
  "scheduling.manage",
];

export const MOBILE_APP_ACCESS_PERMISSIONS: SecurityPermission[] = [
  ...MOBILE_FIELD_PERMISSIONS,
  ...MOBILE_COORDINATOR_PERMISSIONS,
  "tasks.manage",
];

export function hasAnyPermission(
  permissions: SecurityPermissionMap,
  keys: SecurityPermission[]
): boolean {
  return keys.some((key) => hasPermission(permissions, key));
}

export function hasMobileAppAccess(permissions: SecurityPermissionMap): boolean {
  return hasAnyPermission(permissions, MOBILE_APP_ACCESS_PERMISSIONS);
}

export function canUseDispatchBoard(permissions: SecurityPermissionMap): boolean {
  return hasPermission(permissions, "dispatch.manage");
}

export function canUseTeamSchedule(permissions: SecurityPermissionMap): boolean {
  return hasPermission(permissions, "scheduling.manage");
}

export function canUseMobileCoordinatorTools(
  permissions: SecurityPermissionMap
): boolean {
  return hasAnyPermission(permissions, MOBILE_COORDINATOR_PERMISSIONS);
}

export function resolveMobileAccessFlags(user: SessionUser): {
  canDispatch: boolean;
  canTeamSchedule: boolean;
  isCoordinator: boolean;
} {
  if (!user.permissions) {
    return {
      canDispatch: user.jobRole === "DISPATCHER",
      canTeamSchedule: user.jobRole === "DISPATCHER",
      isCoordinator: user.jobRole === "DISPATCHER",
    };
  }

  const canDispatch = canUseDispatchBoard(user.permissions);
  const canTeamSchedule = canUseTeamSchedule(user.permissions);

  return {
    canDispatch,
    canTeamSchedule,
    isCoordinator: canDispatch || canTeamSchedule,
  };
}
