import type {
  SecurityPermission,
  SecurityPermissionMap,
  SessionUser,
} from "@/types/api";
import { isMobileFeatureEnabled } from "@/auth/modules";

export type { SecurityPermission, SecurityPermissionMap };

export type WorkforceRoleSlug =
  | "ADMIN"
  | "SUPERVISOR"
  | "DISPATCHER"
  | "DRIVER";

export function hasPermission(
  permissions: SecurityPermissionMap | undefined,
  key: SecurityPermission
): boolean {
  if (!permissions) {
    return true;
  }
  return Boolean(permissions[key]);
}

export function hasAnyPermission(
  permissions: SecurityPermissionMap | undefined,
  keys: SecurityPermission[]
): boolean {
  if (!permissions) {
    return true;
  }
  return keys.some((key) => hasPermission(permissions, key));
}

const MOBILE_APP_ACCESS_PERMISSIONS: SecurityPermission[] = [
  "field.schedule",
  "field.timecard",
  "field.inspections",
  "field.marketplace",
  "field.leave",
  "field.onboarding",
  "communications.participate",
  "dispatch.manage",
  "scheduling.manage",
  "tasks.manage",
];

export function hasMobileAppAccess(
  permissions: SecurityPermissionMap
): boolean {
  return hasAnyPermission(permissions, MOBILE_APP_ACCESS_PERMISSIONS);
}

function moduleAllows(user: SessionUser, feature: string): boolean {
  return isMobileFeatureEnabled(feature, user.enabledModules);
}

export function canUseMobileTab(
  user: SessionUser,
  tab: "shifts" | "open" | "messages" | "more"
): boolean {
  switch (tab) {
    case "shifts":
      return (
        moduleAllows(user, "shifts") &&
        hasPermission(user.permissions, "field.schedule")
      );
    case "open":
      return (
        moduleAllows(user, "openShifts") &&
        hasPermission(user.permissions, "field.marketplace")
      );
    case "messages":
      return (
        moduleAllows(user, "messages") &&
        hasPermission(user.permissions, "communications.participate")
      );
    case "more":
      return hasAnyPermission(user.permissions, [
        "field.timecard",
        "field.leave",
        "field.schedule",
        "field.onboarding",
        "tasks.manage",
        "field.inspections",
        "dispatch.manage",
        "scheduling.manage",
      ]) &&
        (moduleAllows(user, "timecard") ||
          moduleAllows(user, "leave") ||
          moduleAllows(user, "availability") ||
          moduleAllows(user, "onboarding") ||
          moduleAllows(user, "tasks") ||
          moduleAllows(user, "inspections") ||
          moduleAllows(user, "dispatchBoard") ||
          moduleAllows(user, "teamSchedule") ||
          moduleAllows(user, "performance"));
    default:
      return false;
  }
}

export function canUseTimecard(user: SessionUser): boolean {
  return (
    moduleAllows(user, "timecard") &&
    hasPermission(user.permissions, "field.timecard")
  );
}

export function canUseLeave(user: SessionUser): boolean {
  return (
    moduleAllows(user, "leave") && hasPermission(user.permissions, "field.leave")
  );
}

export function canUseAvailability(user: SessionUser): boolean {
  return (
    moduleAllows(user, "availability") &&
    hasPermission(user.permissions, "field.schedule")
  );
}

export function canUseOnboarding(user: SessionUser): boolean {
  return (
    moduleAllows(user, "onboarding") &&
    hasPermission(user.permissions, "field.onboarding")
  );
}

export function canUseTasks(user: SessionUser): boolean {
  return (
    moduleAllows(user, "tasks") &&
    hasAnyPermission(user.permissions, ["field.schedule", "tasks.manage"])
  );
}

export function canUsePerformance(user: SessionUser): boolean {
  return (
    moduleAllows(user, "performance") &&
    hasPermission(user.permissions, "field.schedule")
  );
}

export function canUseInspections(user: SessionUser): boolean {
  return (
    moduleAllows(user, "inspections") &&
    hasPermission(user.permissions, "field.inspections")
  );
}

export function canUseDispatchBoard(user: SessionUser): boolean {
  return (
    moduleAllows(user, "dispatchBoard") &&
    hasPermission(user.permissions, "dispatch.manage")
  );
}

export function canUseTeamSchedule(user: SessionUser): boolean {
  return (
    moduleAllows(user, "teamSchedule") &&
    hasPermission(user.permissions, "scheduling.manage")
  );
}

export function resolveCoordinatorAccess(user: SessionUser): {
  canDispatch: boolean;
  canTeamSchedule: boolean;
} {
  if (user.permissions) {
    return {
      canDispatch: canUseDispatchBoard(user),
      canTeamSchedule: canUseTeamSchedule(user),
    };
  }

  const isDispatcherJob = user.jobRole === "DISPATCHER";
  return {
    canDispatch: isDispatcherJob && moduleAllows(user, "dispatchBoard"),
    canTeamSchedule: isDispatcherJob && moduleAllows(user, "teamSchedule"),
  };
}
