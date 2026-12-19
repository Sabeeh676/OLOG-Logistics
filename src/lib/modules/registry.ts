import type { SecurityPermission } from "@/lib/security/permissions";

export const TENANT_MODULE_SLUGS = [
  "employees",
  "vehicles",
  "scheduling",
  "dispatch",
  "gps",
  "timecard",
  "leave",
  "timesheets",
  "payroll",
  "marketplace",
  "communications",
  "hr",
  "inspections",
  "tasks",
  "reports",
  "audit",
  "performance",
] as const;

export type TenantModuleSlug = (typeof TENANT_MODULE_SLUGS)[number];

export type TenantModuleMap = Record<TenantModuleSlug, boolean>;

export type TenantModuleDefinition = {
  slug: TenantModuleSlug;
  label: string;
  description: string;
  routes: string[];
  mobileFeatures?: string[];
};

export const TENANT_MODULE_DEFINITIONS: TenantModuleDefinition[] = [
  {
    slug: "employees",
    label: "Employees",
    description: "Workforce directory, profiles, and invites.",
    routes: ["/employees"],
  },
  {
    slug: "vehicles",
    label: "Fleet Registry",
    description: "Vehicle records and fleet management.",
    routes: ["/dashboard/vehicles"],
  },
  {
    slug: "scheduling",
    label: "Scheduling",
    description: "Team scheduling, my schedule, and availability.",
    routes: [
      "/dashboard/scheduling",
      "/dashboard/my-schedule",
      "/dashboard/availability",
      "/schedules",
    ],
    mobileFeatures: ["shifts", "availability", "teamSchedule"],
  },
  {
    slug: "dispatch",
    label: "Dispatch",
    description: "Dispatch board and route assignments.",
    routes: ["/dashboard/dispatch"],
    mobileFeatures: ["dispatchBoard"],
  },
  {
    slug: "gps",
    label: "GPS Tracking",
    description: "Live GPS map and location pings during shifts.",
    routes: ["/dashboard/live-gps"],
    mobileFeatures: ["locationPing"],
  },
  {
    slug: "timecard",
    label: "Time & Attendance",
    description: "Clock in/out, breaks, and timecard.",
    routes: ["/dashboard/timecard", "/dashboard/timesheets/corrections"],
    mobileFeatures: ["timecard"],
  },
  {
    slug: "leave",
    label: "Leave",
    description: "Leave requests and approvals.",
    routes: ["/dashboard/leave", "/dashboard/leave/approvals"],
    mobileFeatures: ["leave"],
  },
  {
    slug: "timesheets",
    label: "Timesheets",
    description: "Timesheet review and approval.",
    routes: ["/dashboard/timesheets"],
  },
  {
    slug: "payroll",
    label: "Payroll Export",
    description: "Payroll file exports.",
    routes: ["/dashboard/payroll"],
  },
  {
    slug: "marketplace",
    label: "Shift Marketplace",
    description: "Open shifts, claims, and swaps.",
    routes: ["/dashboard/marketplace", "/shift-marketplace"],
    mobileFeatures: ["openShifts"],
  },
  {
    slug: "communications",
    label: "Communications",
    description: "Announcements, team chat, and messages.",
    routes: ["/dashboard/communications", "/communications"],
    mobileFeatures: ["messages"],
  },
  {
    slug: "hr",
    label: "HR & Onboarding",
    description: "HR documents and employee onboarding.",
    routes: ["/dashboard/hr", "/dashboard/my-onboarding"],
    mobileFeatures: ["onboarding"],
  },
  {
    slug: "inspections",
    label: "Vehicle Inspections",
    description: "Pre-trip inspections and defect photos.",
    routes: ["/dashboard/inspections", "/vehicle-inspections"],
    mobileFeatures: ["inspections"],
  },
  {
    slug: "tasks",
    label: "Tasks",
    description: "Task assignments and field work items.",
    routes: ["/dashboard/tasks"],
    mobileFeatures: ["tasks"],
  },
  {
    slug: "reports",
    label: "Reports",
    description: "Operational and workforce reports.",
    routes: ["/dashboard/reports"],
  },
  {
    slug: "audit",
    label: "Audit Log",
    description: "Security and change audit history.",
    routes: ["/dashboard/audit"],
  },
  {
    slug: "performance",
    label: "Amazon Performance",
    description: "Weekly Amazon standing imported from the Chrome plugin.",
    routes: [
      "/dashboard/performance",
      "/dashboard/dvic",
      "/dashboard/lunch",
      "/dashboard/load-out",
      "/dashboard/routes",
      "/dashboard/vans",
      "/dashboard/amazon",
    ],
    mobileFeatures: ["performance"],
  },
];

const ROUTE_TO_MODULE = new Map<string, TenantModuleSlug>();

for (const definition of TENANT_MODULE_DEFINITIONS) {
  for (const route of definition.routes) {
    ROUTE_TO_MODULE.set(route, definition.slug);
  }
}

export function defaultEnabledModules(): TenantModuleMap {
  const map = {} as TenantModuleMap;
  for (const slug of TENANT_MODULE_SLUGS) {
    map[slug] = true;
  }
  return map;
}

export function parseEnabledModules(raw: unknown): TenantModuleMap {
  const base = defaultEnabledModules();
  if (!raw || typeof raw !== "object") {
    return base;
  }

  for (const slug of TENANT_MODULE_SLUGS) {
    const value = (raw as Record<string, unknown>)[slug];
    if (typeof value === "boolean") {
      base[slug] = value;
    }
  }

  return base;
}

export function mergeEnabledModules(
  current: TenantModuleMap,
  patch: Partial<TenantModuleMap>
): TenantModuleMap {
  const merged = { ...current };
  for (const slug of TENANT_MODULE_SLUGS) {
    if (typeof patch[slug] === "boolean") {
      merged[slug] = patch[slug]!;
    }
  }
  return merged;
}

export function moduleForRoute(pathname: string): TenantModuleSlug | null {
  const normalized = pathname.split("?")[0] ?? pathname;

  if (normalized === "/dashboard" || normalized.startsWith("/dashboard/settings")) {
    return null;
  }

  const exact = ROUTE_TO_MODULE.get(normalized);
  if (exact) {
    return exact;
  }

  for (const [route, slug] of ROUTE_TO_MODULE.entries()) {
    if (route !== "/dashboard" && normalized.startsWith(`${route}/`)) {
      return slug;
    }
  }

  return null;
}

export function isModuleEnabledForRoute(
  pathname: string,
  modules: TenantModuleMap | undefined
): boolean {
  if (!modules) {
    return true;
  }

  const slug = moduleForRoute(pathname);
  if (!slug) {
    return true;
  }

  return modules[slug];
}

/** Maps permissions to the tenant module that must be enabled. */
export const PERMISSION_TO_MODULE: Partial<
  Record<SecurityPermission, TenantModuleSlug>
> = {
  "scheduling.manage": "scheduling",
  "field.schedule": "scheduling",
  "dispatch.manage": "dispatch",
  "live_gps.view": "gps",
  "field.timecard": "timecard",
  "timesheets.approve": "timesheets",
  "field.leave": "leave",
  "leave.approve": "leave",
  "payroll.export": "payroll",
  "field.marketplace": "marketplace",
  "marketplace.manage": "marketplace",
  "communications.participate": "communications",
  "communications.post": "communications",
  "communications.manage_groups": "communications",
  "hr.manage": "hr",
  "field.onboarding": "hr",
  "field.inspections": "inspections",
  "tasks.manage": "tasks",
  "employees.view": "employees",
  "employees.manage": "employees",
  "vehicles.view": "vehicles",
  "vehicles.manage": "vehicles",
  "reports.view": "reports",
  "audit.view": "audit",
};

export function isMobileFeatureEnabled(
  feature: string,
  modules: TenantModuleMap | undefined
): boolean {
  if (!modules) {
    return true;
  }

  for (const definition of TENANT_MODULE_DEFINITIONS) {
    if (definition.mobileFeatures?.includes(feature)) {
      return modules[definition.slug];
    }
  }

  return true;
}
