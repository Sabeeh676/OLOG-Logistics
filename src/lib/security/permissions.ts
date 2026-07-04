export const SECURITY_PERMISSIONS = [
  "scheduling.manage",
  "dispatch.manage",
  "employees.view",
  "employees.manage",
  "vehicles.view",
  "vehicles.manage",
  "payroll.export",
  "reports.view",
  "timesheets.approve",
  "leave.approve",
  "communications.post",
  "communications.manage_groups",
  "hr.manage",
  "tasks.manage",
  "live_gps.view",
  "marketplace.manage",
  "field.schedule",
  "field.timecard",
  "field.inspections",
  "field.marketplace",
  "field.leave",
  "field.onboarding",
  "communications.participate",
  "settings.manage",
  "security_profiles.manage",
  "users.deactivate",
  "audit.view",
] as const;

export type SecurityPermission = (typeof SECURITY_PERMISSIONS)[number];

export type SecurityPermissionMap = Record<SecurityPermission, boolean>;

export const WORKFORCE_ROLE_SLUGS = [
  "ADMIN",
  "SUPERVISOR",
  "DISPATCHER",
  "DRIVER",
] as const;

export type WorkforceRoleSlug = (typeof WORKFORCE_ROLE_SLUGS)[number];

export const WORKFORCE_ROLE_LABELS: Record<WorkforceRoleSlug, string> = {
  ADMIN: "Company Admin",
  SUPERVISOR: "Supervisor",
  DISPATCHER: "Dispatcher",
  DRIVER: "Driver",
};

export const PERMISSION_LABELS: Record<SecurityPermission, string> = {
  "scheduling.manage": "Build and publish schedules",
  "dispatch.manage": "Dispatch board and routes",
  "employees.view": "View workforce",
  "employees.manage": "Add and edit employees",
  "vehicles.view": "View fleet",
  "vehicles.manage": "Add and edit vehicles",
  "payroll.export": "Export payroll",
  "reports.view": "View reports",
  "timesheets.approve": "Approve timesheets",
  "leave.approve": "Approve leave requests",
  "communications.post": "Post announcements",
  "communications.manage_groups": "Create and manage group chats",
  "hr.manage": "HR and documents",
  "tasks.manage": "Assign and manage tasks",
  "live_gps.view": "Live GPS tracking",
  "marketplace.manage": "Open shifts board (admin view)",
  "field.schedule": "My schedule (mobile/field)",
  "field.timecard": "Clock in and timecard",
  "field.inspections": "Vehicle inspections",
  "field.marketplace": "Claim open shifts",
  "field.leave": "Request leave",
  "field.onboarding": "Complete onboarding",
  "communications.participate": "Team chat and messages",
  "settings.manage": "Company settings",
  "security_profiles.manage": "Edit security profiles",
  "users.deactivate": "Deactivate user accounts",
  "audit.view": "Audit log",
};

const OPERATIONS_PERMISSIONS: SecurityPermission[] = [
  "scheduling.manage",
  "dispatch.manage",
  "employees.view",
  "employees.manage",
  "vehicles.view",
  "vehicles.manage",
  "payroll.export",
  "reports.view",
  "timesheets.approve",
  "leave.approve",
  "communications.post",
  "communications.manage_groups",
  "hr.manage",
  "tasks.manage",
  "live_gps.view",
  "marketplace.manage",
  "communications.participate",
];

const FIELD_PERMISSIONS: SecurityPermission[] = [
  "field.schedule",
  "field.timecard",
  "field.inspections",
  "field.marketplace",
  "field.leave",
  "field.onboarding",
  "communications.participate",
];

function buildMap(enabled: SecurityPermission[]): SecurityPermissionMap {
  const map = {} as SecurityPermissionMap;
  for (const key of SECURITY_PERMISSIONS) {
    map[key] = enabled.includes(key);
  }
  return map;
}

export function defaultPermissionsForRole(
  roleSlug: WorkforceRoleSlug
): SecurityPermissionMap {
  switch (roleSlug) {
    case "ADMIN":
      return buildMap([...SECURITY_PERMISSIONS]);
    case "SUPERVISOR":
    case "DISPATCHER":
      return buildMap(OPERATIONS_PERMISSIONS);
    case "DRIVER":
      return buildMap(FIELD_PERMISSIONS);
    default:
      return buildMap([]);
  }
}

export function emptyPermissionMap(): SecurityPermissionMap {
  return buildMap([]);
}

export function mergePermissionMaps(
  maps: SecurityPermissionMap[]
): SecurityPermissionMap {
  const merged = emptyPermissionMap();
  for (const map of maps) {
    for (const key of SECURITY_PERMISSIONS) {
      merged[key] = merged[key] || map[key];
    }
  }
  return merged;
}

export function parsePermissionMap(raw: unknown): SecurityPermissionMap {
  const base = emptyPermissionMap();
  if (!raw || typeof raw !== "object") {
    return base;
  }

  for (const key of SECURITY_PERMISSIONS) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === "boolean") {
      base[key] = value;
    }
  }
  return base;
}

export function hasPermission(
  permissions: SecurityPermissionMap,
  permission: SecurityPermission
): boolean {
  return Boolean(permissions[permission]);
}
