import type { SessionUser, UserRole } from "@/lib/auth/types";
import { isCoordinatorPortalRole, isDispatcherJobRole } from "@/lib/auth/dispatcher-utils";
import type { SecurityPermission } from "@/lib/security/permissions";
import { hasPermission } from "@/lib/security/permissions";
import {
  isModuleEnabledForRoute,
} from "@/lib/modules/registry";
import { applyNavOrder } from "@/lib/navigation/nav-order";

export type NavItem = {
  label: string;
  href: string;
  icon: string;
  roles: UserRole[];
};

export type DashboardStat = {
  label: string;
  value: string;
  hint: string;
  variant?: "default" | "warning";
  href?: string;
};

export type DashboardAction = {
  href: string;
  label: string;
  description?: string;
};

export const DASHBOARD_NAV: NavItem[] = [
  {
    label: "Overview",
    href: "/dashboard",
    icon: "layout-dashboard",
    roles: ["SYSTEM_ADMIN", "COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"],
  },
  {
    label: "Employees",
    href: "/employees",
    icon: "users",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Fleet Registry",
    href: "/dashboard/vehicles",
    icon: "car",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Dispatch",
    href: "/dashboard/dispatch",
    icon: "map-pin",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Live GPS",
    href: "/dashboard/live-gps",
    icon: "navigation",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Scheduling",
    href: "/dashboard/scheduling",
    icon: "calendar",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "My Schedule",
    href: "/dashboard/my-schedule",
    icon: "calendar-days",
    roles: ["COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"],
  },
  {
    label: "Availability",
    href: "/dashboard/availability",
    icon: "calendar-range",
    roles: ["COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"],
  },
  {
    label: "Time & Attendance",
    href: "/dashboard/timecard",
    icon: "clock",
    roles: ["COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"],
  },
  {
    label: "Leave Approvals",
    href: "/dashboard/leave/approvals",
    icon: "calendar-check",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Leave",
    href: "/dashboard/leave",
    icon: "calendar-off",
    roles: ["SUPERVISOR", "EMPLOYEE"],
  },
  {
    label: "Timesheets",
    href: "/dashboard/timesheets",
    icon: "clipboard-list",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Payroll Export",
    href: "/dashboard/payroll",
    icon: "landmark",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Reports",
    href: "/dashboard/reports",
    icon: "bar-chart",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Performance",
    href: "/dashboard/performance",
    icon: "award",
    roles: ["COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"],
  },
  {
    label: "DVIC Times",
    href: "/dashboard/dvic",
    icon: "clipboard-check",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Lunch Breaks",
    href: "/dashboard/lunch",
    icon: "clock",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Load Out",
    href: "/dashboard/load-out",
    icon: "clipboard-list",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Routes & Vans",
    href: "/dashboard/routes",
    icon: "car",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Vans and assets",
    href: "/dashboard/vans",
    icon: "truck",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Amazon station",
    href: "/dashboard/amazon",
    icon: "truck",
    roles: ["COMPANY_ADMIN", "SUPERVISOR"],
  },
  {
    label: "Audit Log",
    href: "/dashboard/audit",
    icon: "scroll-text",
    roles: ["COMPANY_ADMIN"],
  },
  {
    label: "Shift Marketplace",
    href: "/dashboard/marketplace",
    icon: "repeat",
    roles: ["COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"],
  },
  {
    label: "Communications",
    href: "/dashboard/communications",
    icon: "message-square",
    roles: ["COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"],
  },
  {
    label: "HR & Documents",
    href: "/dashboard/hr",
    icon: "folder-lock",
    roles: ["COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"],
  },
  {
    label: "My Onboarding",
    href: "/dashboard/my-onboarding",
    icon: "clipboard-check",
    roles: ["EMPLOYEE", "SUPERVISOR"],
  },
  {
    label: "Vehicle Inspections",
    href: "/dashboard/inspections",
    icon: "truck",
    roles: ["COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"],
  },
  {
    label: "Tasks",
    href: "/dashboard/tasks",
    icon: "check-square",
    roles: ["COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"],
  },
  {
    label: "System Admin",
    href: "/admin",
    icon: "shield",
    roles: ["SYSTEM_ADMIN"],
  },
  {
    label: "Settings",
    href: "/dashboard/settings",
    icon: "settings",
    roles: ["SYSTEM_ADMIN", "COMPANY_ADMIN"],
  },
  {
    label: "Security",
    href: "/dashboard/security",
    icon: "shield",
    roles: ["SYSTEM_ADMIN", "COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"],
  },
];

/** Role-specific sidebar labels (e.g. driver-friendly copy). */
const NAV_LABEL_OVERRIDES: Partial<Record<UserRole, Record<string, string>>> = {
  COMPANY_ADMIN: {
    "/dashboard/marketplace": "Open Shifts Board",
    "/dashboard/availability": "Team Availability",
  },
  EMPLOYEE: {
    "/dashboard/my-schedule": "My Schedule",
    "/dashboard/availability": "My Availability",
    "/dashboard/timecard": "Time & Attendance",
    "/dashboard/leave": "Leave Request",
    "/dashboard/marketplace": "Open Shifts",
    "/dashboard/inspections": "Inspections",
    "/dashboard/tasks": "My Tasks",
    "/dashboard/communications": "Messages",
    "/dashboard/my-onboarding": "Onboarding",
    "/dashboard/hr": "SOPs",
    "/dashboard/performance": "My Performance",
    "/dashboard/dispatch": "Dispatch Board",
    "/dashboard/scheduling": "Team Scheduling",
  },
};

export const DASHBOARD_STATS: Record<UserRole, DashboardStat[]> = {
  SYSTEM_ADMIN: [
    { label: "Active Tenants", value: "—", hint: "Global platform scope" },
    { label: "Total Users", value: "—", hint: "Across all companies" },
    { label: "System Alerts", value: "—", hint: "Infrastructure & audit" },
    { label: "Billing Accounts", value: "—", hint: "Subscription status" },
  ],
  COMPANY_ADMIN: [
    { label: "Employees On Duty", value: "—", hint: "Currently clocked in" },
    { label: "Late Arrivals Today", value: "—", hint: "Clocked in after scheduled start" },
    { label: "Open Shifts", value: "—", hint: "Active marketplace postings" },
    { label: "Pending Leave", value: "—", hint: "Awaiting supervisor approval" },
    { label: "Vehicle Issues", value: "—", hint: "Maintenance flags & recent defects" },
    { label: "License Alerts", value: "—", hint: "Expired or expiring within 90 days" },
  ],
  SUPERVISOR: [
    { label: "Team On Duty", value: "—", hint: "Currently clocked in" },
    { label: "Late Arrivals Today", value: "—", hint: "Clocked in after scheduled start" },
    { label: "Open Shifts", value: "—", hint: "Active marketplace postings" },
    { label: "Pending Leave", value: "—", hint: "Awaiting supervisor approval" },
    { label: "Vehicle Issues", value: "—", hint: "Maintenance flags & recent defects" },
  ],
  EMPLOYEE: [
    { label: "Upcoming Shifts", value: "—", hint: "Assigned in the next 7 days" },
    { label: "Open Shifts", value: "—", hint: "Available to claim" },
    { label: "Hours This Week", value: "—", hint: "From time punches" },
    { label: "Shifts Today", value: "—", hint: "On your schedule today" },
  ],
};

export const DASHBOARD_ACTIONS: Record<UserRole, DashboardAction[]> = {
  SYSTEM_ADMIN: [
    { href: "/admin", label: "System Administration" },
    { href: "/dashboard/settings", label: "Platform Settings" },
  ],
  COMPANY_ADMIN: [
    { href: "/employees", label: "Manage Employees" },
    { href: "/dashboard/hr", label: "HR & Documents" },
    { href: "/dashboard/vehicles", label: "Fleet Registry" },
    { href: "/dashboard/dispatch", label: "Dispatch Board" },
    { href: "/dashboard/live-gps", label: "Live GPS Map" },
    { href: "/dashboard/scheduling", label: "Scheduling" },
    { href: "/dashboard/timesheets", label: "Timesheet Approvals" },
    { href: "/dashboard/payroll", label: "Payroll Export" },
    { href: "/dashboard/reports", label: "Operations Reports" },
    { href: "/dashboard/audit", label: "Audit Log" },
    { href: "/dashboard/marketplace", label: "Open Shifts Board" },
    { href: "/dashboard/inspections", label: "Fleet Inspections" },
    { href: "/dashboard/communications", label: "Announcements" },
    { href: "/dashboard/tasks", label: "Task Assignments" },
    { href: "/dashboard/settings", label: "Company Settings" },
  ],
  SUPERVISOR: [
    { href: "/employees", label: "View Team" },
    { href: "/dashboard/hr", label: "HR & Documents" },
    { href: "/dashboard/dispatch", label: "Dispatch Board" },
    { href: "/dashboard/live-gps", label: "Live GPS Map" },
    { href: "/dashboard/scheduling", label: "Scheduling" },
    { href: "/dashboard/timesheets", label: "Timesheet Approvals" },
    { href: "/dashboard/reports", label: "Operations Reports" },
    { href: "/dashboard/my-schedule", label: "Team Schedule" },
    { href: "/dashboard/marketplace", label: "Open Shifts" },
    { href: "/dashboard/communications", label: "Team Messages" },
    { href: "/dashboard/tasks", label: "Task Assignments" },
    { href: "/dashboard/inspections", label: "Inspection Reports" },
  ],
  EMPLOYEE: [
    {
      href: "/dashboard/my-schedule",
      label: "View My Schedule",
      description: "See your upcoming assigned shifts",
    },
    {
      href: "/dashboard/timecard",
      label: "Time & Attendance",
      description: "Clock in, review hours, and submit your timesheet",
    },
    {
      href: "/dashboard/marketplace",
      label: "Browse Open Shifts",
      description: "Claim or request available shifts",
    },
    {
      href: "/dashboard/inspections",
      label: "Submit Inspection",
      description: "Complete pre-trip or post-trip checklists",
    },
    {
      href: "/dashboard/communications",
      label: "Team Messages",
      description: "Read announcements and chat with supervisors",
    },
    {
      href: "/dashboard/tasks",
      label: "My Tasks",
      description: "View and complete assigned work items",
    },
    {
      href: "/dashboard/my-onboarding",
      label: "Complete Onboarding",
      description: "Upload HR documents and sign required acknowledgments",
    },
    {
      href: "/dashboard/hr",
      label: "Company SOPs",
      description: "Read standard operating procedures and company work rules",
    },
  ],
};

/** Dispatcher field employees get coordinator quick links on the web dashboard. */
export function getDashboardActionsForUser(user: SessionUser): DashboardAction[] {
  const base = DASHBOARD_ACTIONS[user.role] ?? [];

  if (!isDispatcherJobRole(user.jobRole)) {
    return base;
  }

  const coordinatorActions: DashboardAction[] = [
    {
      href: "/dashboard/dispatch",
      label: "Dispatch Board",
      description: "Assign drivers and vehicles to active routes",
    },
    {
      href: "/dashboard/scheduling",
      label: "Team Scheduling",
      description: "Plan and adjust the crew schedule",
    },
  ];

  const existing = new Set(base.map((action) => action.href));
  return [
    ...coordinatorActions.filter((action) => !existing.has(action.href)),
    ...base,
  ];
}

export const DASHBOARD_SUBTITLES: Record<UserRole, string> = {
  SYSTEM_ADMIN: "Global system overview and tenant management.",
  COMPANY_ADMIN: "Company-wide workforce operations and configuration.",
  SUPERVISOR: "Team schedules, approvals, and daily operations.",
  EMPLOYEE: "Your shifts, available work, and daily inspections.",
};

export function getNavForRole(role: UserRole): NavItem[] {
  const overrides = NAV_LABEL_OVERRIDES[role] ?? {};

  return DASHBOARD_NAV.filter((item) => item.roles.includes(role)).map(
    (item) => ({
      ...item,
      label: overrides[item.href] ?? item.label,
    })
  );
}

const DISPATCHER_EXTRA_NAV: NavItem[] = [
  {
    label: "Dispatch",
    href: "/dashboard/dispatch",
    icon: "map-pin",
    roles: ["EMPLOYEE"],
  },
  {
    label: "Team Scheduling",
    href: "/dashboard/scheduling",
    icon: "calendar",
    roles: ["EMPLOYEE"],
  },
  {
    label: "Employees",
    href: "/employees",
    icon: "users",
    roles: ["EMPLOYEE"],
  },
  {
    label: "Fleet Registry",
    href: "/dashboard/vehicles",
    icon: "car",
    roles: ["EMPLOYEE"],
  },
  {
    label: "Payroll Export",
    href: "/dashboard/payroll",
    icon: "landmark",
    roles: ["EMPLOYEE"],
  },
];

const LEGACY_ROUTE_ALIASES: Record<string, string> = {
  "/schedules": "/dashboard/my-schedule",
  "/shift-marketplace": "/dashboard/marketplace",
  "/vehicle-inspections": "/dashboard/inspections",
  "/communications": "/dashboard/communications",
};

/** Any matching permission grants access to the route (when session is enriched). */
const ROUTE_PERMISSION_OPTIONS: Record<string, SecurityPermission[]> = {
  "/employees": ["employees.view", "employees.manage"],
  "/dashboard/vehicles": ["vehicles.view", "vehicles.manage"],
  "/dashboard/dispatch": ["dispatch.manage"],
  "/dashboard/live-gps": ["live_gps.view"],
  "/dashboard/scheduling": ["scheduling.manage"],
  "/dashboard/my-schedule": ["field.schedule", "scheduling.manage"],
  "/dashboard/availability": ["field.schedule", "scheduling.manage"],
  "/dashboard/timecard": ["field.timecard", "timesheets.approve"],
  "/dashboard/leave/approvals": ["leave.approve"],
  "/dashboard/leave": ["field.leave", "leave.approve"],
  "/dashboard/timesheets": ["timesheets.approve"],
  "/dashboard/payroll": ["payroll.export"],
  "/dashboard/reports": ["reports.view"],
  "/dashboard/performance": ["reports.view", "employees.view", "field.schedule"],
  "/dashboard/audit": ["audit.view"],
  "/dashboard/marketplace": ["marketplace.manage", "field.marketplace"],
  "/dashboard/communications": ["communications.participate", "communications.post"],
  "/dashboard/hr": ["hr.manage", "field.onboarding"],
  "/dashboard/my-onboarding": ["field.onboarding", "hr.manage"],
  "/dashboard/inspections": ["field.inspections", "vehicles.view"],
  "/dashboard/tasks": ["tasks.manage", "field.schedule"],
  "/dashboard/settings": ["settings.manage"],
};

function routeAllowedByPermissions(user: SessionUser, pathname: string): boolean | null {
  if (!user.permissions) {
    return null;
  }

  const resolvedPath = LEGACY_ROUTE_ALIASES[pathname] ?? pathname;
  const options = ROUTE_PERMISSION_OPTIONS[resolvedPath];

  if (!options) {
    return null;
  }

  return options.some((permission) => hasPermission(user.permissions!, permission));
}

function navItemModuleAllowed(user: SessionUser, item: NavItem): boolean {
  return isModuleEnabledForRoute(item.href, user.enabledModules);
}

function navItemAllowed(user: SessionUser, item: NavItem): boolean {
  if (!navItemModuleAllowed(user, item)) {
    return false;
  }

  const permissionCheck = routeAllowedByPermissions(user, item.href);
  if (permissionCheck !== null) {
    return permissionCheck;
  }

  return item.roles.includes(user.role);
}

export function getNavForUser(user: SessionUser): NavItem[] {
  const base = getNavForRole(user.role).filter((item) => navItemAllowed(user, item));

  let items: NavItem[];

  if (user.permissions) {
    const existing = new Set(base.map((item) => item.href));
    const extras = DASHBOARD_NAV.filter(
      (item) => !existing.has(item.href) && navItemAllowed(user, item)
    );
    items = [...base, ...extras];
  } else if (!isDispatcherJobRole(user.jobRole)) {
    items = base;
  } else {
    const existing = new Set(base.map((item) => item.href));
    const extras = DISPATCHER_EXTRA_NAV.filter(
      (item) => !existing.has(item.href) && navItemAllowed(user, item)
    );
    items = [...base, ...extras];
  }

  return applyNavOrder(items, user.navOrder);
}

export function canUserAccessRoute(user: SessionUser, pathname: string): boolean {
  const resolvedPath = LEGACY_ROUTE_ALIASES[pathname] ?? pathname;

  if (!isModuleEnabledForRoute(resolvedPath, user.enabledModules)) {
    return false;
  }

  const permissionCheck = routeAllowedByPermissions(user, pathname);
  if (permissionCheck !== null) {
    return permissionCheck;
  }

  if (canAccessRoute(user.role, pathname)) {
    return true;
  }

  const coordinatorPaths = [
    "/dashboard/dispatch",
    "/dashboard/scheduling",
    "/dashboard/payroll",
    "/employees",
    "/dashboard/vehicles",
  ];
  const isCoordinatorPath = coordinatorPaths.some(
    (href) => resolvedPath === href || resolvedPath.startsWith(`${href}/`)
  );

  if (!isCoordinatorPath) {
    return false;
  }

  if (isCoordinatorPortalRole(user.role)) {
    return true;
  }

  if (user.role === "EMPLOYEE") {
    if (user.jobRole === undefined) {
      return true;
    }
    return isDispatcherJobRole(user.jobRole);
  }

  return false;
}

export function canAccessRoute(role: UserRole, pathname: string): boolean {
  if (pathname === "/dashboard") return true;

  const resolvedPath = LEGACY_ROUTE_ALIASES[pathname] ?? pathname;

  const item = DASHBOARD_NAV.find((nav) => {
    if (resolvedPath === nav.href) return true;
    if (nav.href === "/dashboard") return false;
    return resolvedPath.startsWith(`${nav.href}/`);
  });

  if (!item) return false;
  return item.roles.includes(role);
}

export function getRolesForRoute(pathname: string): UserRole[] | null {
  const resolvedPath = LEGACY_ROUTE_ALIASES[pathname] ?? pathname;

  if (resolvedPath === "/dashboard") {
    return DASHBOARD_NAV.find((nav) => nav.href === "/dashboard")?.roles ?? null;
  }

  const item = DASHBOARD_NAV.find((nav) => {
    if (resolvedPath === nav.href) return true;
    if (nav.href === "/dashboard") return false;
    return resolvedPath.startsWith(`${nav.href}/`);
  });

  return item?.roles ?? null;
}
