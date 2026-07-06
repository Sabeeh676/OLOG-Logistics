/**
 * Permission gates for tenant API routes.
 * Replaces legacy requireApiRoles(*) checks with Security Profile permissions.
 */
import type { SessionUser } from "@/lib/auth/types";
import {
  requireAnyPermission,
  requirePermission,
} from "@/lib/security/require-permission";
import {
  MOBILE_APP_ACCESS_PERMISSIONS,
} from "@/lib/security/mobile-field";

export async function requireEmployeesViewAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["employees.view", "employees.manage"], user);
}

export async function requireEmployeesManageAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("employees.manage", user);
}

export async function requireVehiclesViewAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["vehicles.view", "vehicles.manage", "field.inspections"], user);
}

export async function requireVehiclesManageAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("vehicles.manage", user);
}

export async function requirePayrollExportAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("payroll.export", user);
}

export async function requireSchedulingManageAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("scheduling.manage", user);
}

export async function requireSchedulingReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["scheduling.manage", "field.schedule"], user);
}

export async function requireDispatchManageAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("dispatch.manage", user);
}

/** Dispatch board or team scheduling (coordinator tools). */
export async function requireCoordinatorAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["dispatch.manage", "scheduling.manage"], user);
}

export async function requireTimesheetReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["field.timecard", "timesheets.approve"], user);
}

export async function requireTimesheetApproveAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("timesheets.approve", user);
}

export async function requireTimesheetGenerateAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["timesheets.approve", "field.timecard"], user);
}

export async function requireTimesheetSubmitAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["field.timecard", "timesheets.approve"], user);
}

export async function requireAttendancePunchAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("field.timecard", user);
}

export async function requireAttendanceReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["field.timecard", "timesheets.approve"], user);
}

export async function requireMarketplaceReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["field.marketplace", "marketplace.manage"], user);
}

export async function requireMarketplaceClaimAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("field.marketplace", user);
}

export async function requireMarketplaceApproveAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("marketplace.manage", user);
}

export async function requireLeaveReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["field.leave", "leave.approve"], user);
}

export async function requireLeaveSubmitAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("field.leave", user);
}

export async function requireLeaveApproveAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("leave.approve", user);
}

export async function requireTasksReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["field.schedule", "tasks.manage"], user);
}

export async function requireTasksManageAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("tasks.manage", user);
}

export async function requireTasksUpdateOwnAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["field.schedule", "tasks.manage"], user);
}

export async function requireHrReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["hr.manage", "field.onboarding"], user);
}

export async function requireHrWriteAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("hr.manage", user);
}

export async function requireOnboardingSelfAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["field.onboarding", "hr.manage"], user);
}

export async function requireHrOrOnboardingSelfAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["hr.manage", "field.onboarding"], user);
}

export async function requireInspectionReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["field.inspections", "vehicles.view"], user);
}

export async function requireInspectionWriteAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("field.inspections", user);
}

export async function requireSettingsReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("settings.manage", user);
}

export async function requireSettingsWriteAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("settings.manage", user);
}

export async function requireLocationsReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["settings.manage", "scheduling.manage"], user);
}

export async function requireLocationsWriteAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("settings.manage", user);
}

export async function requireReportsReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("reports.view", user);
}

export async function requireAuditReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("audit.view", user);
}

export async function requireWebhooksManageAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("settings.manage", user);
}

export async function requireLiveGpsReadAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("live_gps.view", user);
}

export async function requireComplianceAdminAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(["reports.view", "hr.manage"], user);
}

export async function requireSecurityProfilesManageAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("security_profiles.manage", user);
}

export async function requireCommunicationsPostAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("communications.post", user);
}

export async function requireUserDeactivateAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requirePermission("users.deactivate", user);
}

/** Mobile app session features (push tokens, home, etc.). */
export async function requireMobileAppAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(MOBILE_APP_ACCESS_PERMISSIONS, user);
}

/** GPS location pings while on shift or dispatch. */
export async function requireFieldLocationAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireAnyPermission(
    ["field.timecard", "field.schedule", "dispatch.manage"],
    user
  );
}

/** In-app notification feed for any active app user. */
export async function requireNotificationsAccess(
  user?: SessionUser
): Promise<SessionUser> {
  return requireMobileAppAccess(user);
}
