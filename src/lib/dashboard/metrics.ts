import { LATE_GRACE_MINUTES } from "@/lib/attendance/constants";
import {
  computeDayPunchMetrics,
  formatMinutesAsHours,
  toDateKey,
} from "@/lib/attendance/hours";
import type { DashboardStat } from "@/lib/auth/permissions";
import type { UserRole } from "@/lib/auth/types";
import { countActionableVehicleMaintenanceAlerts } from "@/lib/fleet/maintenance-scan";
import { countActionableLicenseAlerts } from "@/lib/compliance/license-scan";
import { countActionableDocumentExpiryAlerts } from "@/lib/hr/document-expiry";
import { serializeTimePunch } from "@/lib/attendance/types";
import { formatFullName } from "@/lib/employees/types";
import { formatAppDate, formatAppTime } from "@/lib/format/date";
import { LEAVE_TYPE_LABELS } from "@/lib/leave/types";
import { prisma } from "@/lib/prisma";
import { employeeVisibleShiftFilter, publishAssignedDraftShiftsForEmployee } from "@/lib/shifts/publish";

const ON_DUTY_PUNCH_TYPES = new Set(["CLOCK_IN", "BREAK_START", "BREAK_END"]);
const RECENT_INSPECTION_DAYS = 30;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidTenantId(tenantId: string): boolean {
  return UUID_RE.test(tenantId);
}

export type OperationsDashboardMetrics = {
  employeesOnDuty: number;
  lateArrivalsToday: number;
  openShifts: number;
  pendingLeaveRequests: number;
  vehiclesFlaggedMaintenance: number;
  licenseComplianceAlerts: number;
  documentExpiryAlerts: number;
  draftShiftsThisWeek: number;
};

export type OnDutyEmployeeRow = {
  employeeId: string;
  name: string;
  status: "CLOCKED_IN" | "ON_BREAK";
  since: string;
};

export type LateArrivalRow = {
  employeeId: string;
  name: string;
  scheduledStart: string;
  clockInAt: string;
  minutesLate: number;
};

export type OpenShiftRow = {
  id: string;
  startTime: string;
  endTime: string;
  locationName: string | null;
};

export type PendingLeaveRow = {
  id: string;
  employeeName: string;
  leaveType: string;
  startDate: string;
  endDate: string;
};

export type OperationsDashboardDetails = {
  onDuty: OnDutyEmployeeRow[];
  lateToday: LateArrivalRow[];
  openShifts: OpenShiftRow[];
  pendingLeave: PendingLeaveRow[];
};

export type EmployeeDashboardMetrics = {
  upcomingShifts: number;
  openShifts: number;
  hoursThisWeekLabel: string;
  shiftsToday: number;
};

export type SystemDashboardMetrics = {
  activeTenants: number;
  totalUsers: number;
  totalEmployees: number;
  pendingLeaveRequests: number;
};

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

function startOfWeek(date: Date): Date {
  const d = startOfDay(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export async function resolveTeamEmployeeIds(
  tenantId: string,
  supervisorUserId: string
): Promise<string[] | undefined> {
  const supervisorEmployee = await prisma.employee.findFirst({
    where: { tenantId, userId: supervisorUserId, isActive: true },
    select: { id: true },
  });

  if (!supervisorEmployee) return undefined;

  const reports = await prisma.employee.findMany({
    where: { tenantId, supervisorId: supervisorEmployee.id, isActive: true },
    select: { id: true },
  });

  return reports.map((report) => report.id);
}

async function countEmployeesOnDuty(
  tenantId: string,
  scopeEmployeeIds?: string[]
): Promise<number> {
  if (!isValidTenantId(tenantId)) return 0;
  if (scopeEmployeeIds && scopeEmployeeIds.length === 0) return 0;

  const punches = await prisma.timePunch.findMany({
    where: {
      tenantId,
      employee: {
        isActive: true,
        ...(scopeEmployeeIds?.length ? { id: { in: scopeEmployeeIds } } : {}),
      },
    },
    orderBy: { punchedAt: "desc" },
    select: { employeeId: true, type: true },
  });

  const latestByEmployee = new Map<string, string>();
  for (const punch of punches) {
    if (!latestByEmployee.has(punch.employeeId)) {
      latestByEmployee.set(punch.employeeId, punch.type);
    }
  }

  let count = 0;
  for (const type of latestByEmployee.values()) {
    if (ON_DUTY_PUNCH_TYPES.has(type)) count += 1;
  }
  return count;
}

async function countLateArrivalsToday(
  tenantId: string,
  scopeEmployeeIds?: string[]
): Promise<number> {
  if (scopeEmployeeIds && scopeEmployeeIds.length === 0) return 0;

  const todayStart = startOfDay(new Date());
  const todayEnd = endOfDay(new Date());
  const graceMs = LATE_GRACE_MINUTES * 60_000;

  const shifts = await prisma.shift.findMany({
    where: {
      tenantId,
      status: { not: "CANCELLED" },
      employeeId: scopeEmployeeIds?.length
        ? { in: scopeEmployeeIds }
        : { not: null },
      startTime: { gte: todayStart, lte: todayEnd },
    },
    select: { employeeId: true, startTime: true },
  });

  const scheduledByEmployee = new Map<string, Date>();
  for (const shift of shifts) {
    if (!shift.employeeId) continue;
    const existing = scheduledByEmployee.get(shift.employeeId);
    if (!existing || shift.startTime < existing) {
      scheduledByEmployee.set(shift.employeeId, shift.startTime);
    }
  }

  if (scheduledByEmployee.size === 0) return 0;

  const employeeIds = [...scheduledByEmployee.keys()];
  const punches = await prisma.timePunch.findMany({
    where: {
      tenantId,
      employeeId: { in: employeeIds },
      type: "CLOCK_IN",
      punchedAt: { gte: todayStart, lte: todayEnd },
    },
    orderBy: { punchedAt: "asc" },
  });

  const firstClockIn = new Map<string, Date>();
  for (const punch of punches) {
    if (!firstClockIn.has(punch.employeeId)) {
      firstClockIn.set(punch.employeeId, punch.punchedAt);
    }
  }

  let lateCount = 0;
  for (const [employeeId, scheduledStart] of scheduledByEmployee) {
    const clockIn = firstClockIn.get(employeeId);
    if (!clockIn) continue;
    if (clockIn.getTime() - scheduledStart.getTime() > graceMs) {
      lateCount += 1;
    }
  }

  return lateCount;
}

async function countOpenShifts(tenantId: string): Promise<number> {
  return prisma.shift.count({
    where: {
      tenantId,
      isOpen: true,
      status: { in: ["UNASSIGNED", "ASSIGNED"] },
      endTime: { gt: new Date() },
    },
  });
}

async function countPendingLeaveRequests(
  tenantId: string,
  scopeEmployeeIds?: string[]
): Promise<number> {
  if (scopeEmployeeIds && scopeEmployeeIds.length === 0) return 0;

  return prisma.leaveRequest.count({
    where: {
      tenantId,
      status: "PENDING",
      ...(scopeEmployeeIds?.length ? { employeeId: { in: scopeEmployeeIds } } : {}),
    },
  });
}

async function countVehiclesFlaggedMaintenance(tenantId: string): Promise<number> {
  if (!isValidTenantId(tenantId)) return 0;

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - RECENT_INSPECTION_DAYS);

  const statusFlagged = await prisma.vehicle.findMany({
    where: {
      tenantId,
      status: { in: ["MAINTENANCE", "OUT_OF_SERVICE"] },
    },
    select: { id: true },
  });

  const defectInspections = await prisma.vehicleInspection.findMany({
    where: {
      tenantId,
      submittedAt: { gte: cutoff },
      hasDefects: true,
      vehicleId: { not: null },
    },
    select: { vehicleId: true },
  });

  const maintenanceInspections = await prisma.vehicleInspection.findMany({
    where: {
      tenantId,
      submittedAt: { gte: cutoff },
      status: "MAINTENANCE_REQUIRED",
      vehicleId: { not: null },
    },
    select: { vehicleId: true },
  });

  const ids = new Set<string>();
  for (const vehicle of statusFlagged) ids.add(vehicle.id);
  for (const inspection of defectInspections) {
    if (inspection.vehicleId) ids.add(inspection.vehicleId);
  }
  for (const inspection of maintenanceInspections) {
    if (inspection.vehicleId) ids.add(inspection.vehicleId);
  }

  const pmAlerts = await countActionableVehicleMaintenanceAlerts(tenantId);
  return ids.size + pmAlerts;
}

async function countDraftShiftsThisWeek(tenantId: string): Promise<number> {
  const weekStart = startOfWeek(new Date());
  const weekEnd = endOfDay(new Date(weekStart));
  weekEnd.setDate(weekEnd.getDate() + 6);

  return prisma.shift.count({
    where: {
      tenantId,
      publishedAt: null,
      status: { not: "CANCELLED" },
      startTime: { gte: weekStart, lte: weekEnd },
    },
  });
}

const LIST_LIMIT = 6;

async function listEmployeesOnDuty(
  tenantId: string,
  scopeEmployeeIds?: string[]
): Promise<OnDutyEmployeeRow[]> {
  if (!isValidTenantId(tenantId)) return [];
  if (scopeEmployeeIds && scopeEmployeeIds.length === 0) return [];

  const punches = await prisma.timePunch.findMany({
    where: {
      tenantId,
      employee: {
        isActive: true,
        ...(scopeEmployeeIds?.length ? { id: { in: scopeEmployeeIds } } : {}),
      },
    },
    orderBy: { punchedAt: "desc" },
    select: {
      employeeId: true,
      type: true,
      punchedAt: true,
      employee: { select: { firstName: true, lastName: true } },
    },
  });

  const latestByEmployee = new Map<
    string,
    { type: string; punchedAt: Date; firstName: string; lastName: string }
  >();
  for (const punch of punches) {
    if (!latestByEmployee.has(punch.employeeId)) {
      latestByEmployee.set(punch.employeeId, {
        type: punch.type,
        punchedAt: punch.punchedAt,
        firstName: punch.employee.firstName,
        lastName: punch.employee.lastName,
      });
    }
  }

  const rows: OnDutyEmployeeRow[] = [];
  for (const [employeeId, latest] of latestByEmployee) {
    if (!ON_DUTY_PUNCH_TYPES.has(latest.type)) continue;
    rows.push({
      employeeId,
      name: formatFullName(latest.firstName, latest.lastName),
      status: latest.type === "BREAK_START" ? "ON_BREAK" : "CLOCKED_IN",
      since: latest.punchedAt.toISOString(),
    });
  }

  return rows
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, LIST_LIMIT);
}

async function listLateArrivalsToday(
  tenantId: string,
  scopeEmployeeIds?: string[]
): Promise<LateArrivalRow[]> {
  if (scopeEmployeeIds && scopeEmployeeIds.length === 0) return [];

  const todayStart = startOfDay(new Date());
  const todayEnd = endOfDay(new Date());
  const graceMs = LATE_GRACE_MINUTES * 60_000;

  const shifts = await prisma.shift.findMany({
    where: {
      tenantId,
      status: { not: "CANCELLED" },
      employeeId: scopeEmployeeIds?.length
        ? { in: scopeEmployeeIds }
        : { not: null },
      startTime: { gte: todayStart, lte: todayEnd },
    },
    select: {
      employeeId: true,
      startTime: true,
      employee: { select: { firstName: true, lastName: true } },
    },
  });

  const scheduledByEmployee = new Map<
    string,
    { startTime: Date; firstName: string; lastName: string }
  >();
  for (const shift of shifts) {
    if (!shift.employeeId) continue;
    const existing = scheduledByEmployee.get(shift.employeeId);
    if (!existing || shift.startTime < existing.startTime) {
      scheduledByEmployee.set(shift.employeeId, {
        startTime: shift.startTime,
        firstName: shift.employee!.firstName,
        lastName: shift.employee!.lastName,
      });
    }
  }

  if (scheduledByEmployee.size === 0) return [];

  const employeeIds = [...scheduledByEmployee.keys()];
  const punches = await prisma.timePunch.findMany({
    where: {
      tenantId,
      employeeId: { in: employeeIds },
      type: "CLOCK_IN",
      punchedAt: { gte: todayStart, lte: todayEnd },
    },
    orderBy: { punchedAt: "asc" },
  });

  const firstClockIn = new Map<string, Date>();
  for (const punch of punches) {
    if (!firstClockIn.has(punch.employeeId)) {
      firstClockIn.set(punch.employeeId, punch.punchedAt);
    }
  }

  const rows: LateArrivalRow[] = [];
  for (const [employeeId, scheduled] of scheduledByEmployee) {
    const clockIn = firstClockIn.get(employeeId);
    if (!clockIn) continue;
    const lateMs = clockIn.getTime() - scheduled.startTime.getTime();
    if (lateMs <= graceMs) continue;
    rows.push({
      employeeId,
      name: formatFullName(scheduled.firstName, scheduled.lastName),
      scheduledStart: scheduled.startTime.toISOString(),
      clockInAt: clockIn.toISOString(),
      minutesLate: Math.round(lateMs / 60_000),
    });
  }

  return rows
    .sort((a, b) => b.minutesLate - a.minutesLate)
    .slice(0, LIST_LIMIT);
}

async function listOpenShifts(tenantId: string): Promise<OpenShiftRow[]> {
  const shifts = await prisma.shift.findMany({
    where: {
      tenantId,
      isOpen: true,
      status: { in: ["UNASSIGNED", "ASSIGNED"] },
      endTime: { gt: new Date() },
    },
    orderBy: { startTime: "asc" },
    take: LIST_LIMIT,
    select: {
      id: true,
      startTime: true,
      endTime: true,
      locationName: true,
    },
  });

  return shifts.map((shift) => ({
    id: shift.id,
    startTime: shift.startTime.toISOString(),
    endTime: shift.endTime.toISOString(),
    locationName: shift.locationName,
  }));
}

async function listPendingLeaveRequests(
  tenantId: string,
  scopeEmployeeIds?: string[]
): Promise<PendingLeaveRow[]> {
  if (scopeEmployeeIds && scopeEmployeeIds.length === 0) return [];

  const requests = await prisma.leaveRequest.findMany({
    where: {
      tenantId,
      status: "PENDING",
      ...(scopeEmployeeIds?.length ? { employeeId: { in: scopeEmployeeIds } } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: LIST_LIMIT,
    select: {
      id: true,
      leaveType: true,
      startDate: true,
      endDate: true,
      employee: { select: { firstName: true, lastName: true } },
    },
  });

  return requests.map((request) => ({
    id: request.id,
    employeeName: formatFullName(
      request.employee.firstName,
      request.employee.lastName
    ),
    leaveType: LEAVE_TYPE_LABELS[request.leaveType],
    startDate: request.startDate.toISOString(),
    endDate: request.endDate.toISOString(),
  }));
}

export async function getOperationsDashboardDetails(
  tenantId: string,
  options?: { scopeEmployeeIds?: string[] }
): Promise<OperationsDashboardDetails> {
  if (!isValidTenantId(tenantId)) {
    return { onDuty: [], lateToday: [], openShifts: [], pendingLeave: [] };
  }

  const scope = options?.scopeEmployeeIds;
  const [onDuty, lateToday, openShifts, pendingLeave] = await Promise.all([
    listEmployeesOnDuty(tenantId, scope),
    listLateArrivalsToday(tenantId, scope),
    listOpenShifts(tenantId),
    listPendingLeaveRequests(tenantId, scope),
  ]);

  return { onDuty, lateToday, openShifts, pendingLeave };
}

export async function getOperationsDashboardMetrics(
  tenantId: string,
  options?: { scopeEmployeeIds?: string[] }
): Promise<OperationsDashboardMetrics> {
  if (!isValidTenantId(tenantId)) {
    return {
      employeesOnDuty: 0,
      lateArrivalsToday: 0,
      openShifts: 0,
      pendingLeaveRequests: 0,
      vehiclesFlaggedMaintenance: 0,
      licenseComplianceAlerts: 0,
      documentExpiryAlerts: 0,
      draftShiftsThisWeek: 0,
    };
  }

  const scope = options?.scopeEmployeeIds;

  const [
    employeesOnDuty,
    lateArrivalsToday,
    openShifts,
    pendingLeaveRequests,
    vehiclesFlaggedMaintenance,
    licenseComplianceAlerts,
    documentExpiryAlerts,
    draftShiftsThisWeek,
  ] = await Promise.all([
    countEmployeesOnDuty(tenantId, scope),
    countLateArrivalsToday(tenantId, scope),
    countOpenShifts(tenantId),
    countPendingLeaveRequests(tenantId, scope),
    countVehiclesFlaggedMaintenance(tenantId),
    countActionableLicenseAlerts(tenantId),
    countActionableDocumentExpiryAlerts(tenantId),
    countDraftShiftsThisWeek(tenantId),
  ]);

  return {
    employeesOnDuty,
    lateArrivalsToday,
    openShifts,
    pendingLeaveRequests,
    vehiclesFlaggedMaintenance,
    licenseComplianceAlerts,
    documentExpiryAlerts,
    draftShiftsThisWeek,
  };
}

export async function getEmployeeDashboardMetrics(
  tenantId: string,
  employeeId: string
): Promise<EmployeeDashboardMetrics> {
  await publishAssignedDraftShiftsForEmployee(tenantId, employeeId);

  const now = new Date();
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);
  const weekStart = startOfWeek(now);
  const weekEnd = endOfDay(new Date(weekStart));
  weekEnd.setDate(weekEnd.getDate() + 6);

  const horizon = new Date(now);
  horizon.setDate(horizon.getDate() + 7);

  const [upcomingShifts, openShifts, shiftsToday, weekPunches] = await Promise.all([
    prisma.shift.count({
      where: {
        tenantId,
        employeeId,
        status: { in: ["ASSIGNED", "COMPLETED"] },
        startTime: { gte: now, lte: horizon },
        ...employeeVisibleShiftFilter,
      },
    }),
    countOpenShifts(tenantId),
    prisma.shift.count({
      where: {
        tenantId,
        employeeId,
        status: { in: ["ASSIGNED", "COMPLETED"] },
        startTime: { gte: todayStart, lte: todayEnd },
        ...employeeVisibleShiftFilter,
      },
    }),
    prisma.timePunch.findMany({
      where: {
        tenantId,
        employeeId,
        punchedAt: { gte: weekStart, lte: weekEnd },
      },
      orderBy: { punchedAt: "asc" },
    }),
  ]);

  const punchesByDay = new Map<string, ReturnType<typeof serializeTimePunch>[]>();
  for (const punch of weekPunches) {
    const serialized = serializeTimePunch(punch);
    const key = toDateKey(new Date(serialized.punchedAt));
    const list = punchesByDay.get(key) ?? [];
    list.push(serialized);
    punchesByDay.set(key, list);
  }

  let weekMinutes = 0;
  for (const dayPunches of punchesByDay.values()) {
    weekMinutes += computeDayPunchMetrics(dayPunches, { now }).minutesWorked;
  }

  return {
    upcomingShifts,
    openShifts,
    hoursThisWeekLabel: formatMinutesAsHours(weekMinutes),
    shiftsToday,
  };
}

export async function getSystemDashboardMetrics(): Promise<SystemDashboardMetrics> {
  const [activeTenants, totalUsers, totalEmployees, pendingLeaveRequests] =
    await Promise.all([
      prisma.tenant.count({ where: { isActive: true } }),
      prisma.user.count({ where: { isActive: true } }),
      prisma.employee.count({ where: { isActive: true } }),
      prisma.leaveRequest.count({ where: { status: "PENDING" } }),
    ]);

  return {
    activeTenants,
    totalUsers,
    totalEmployees,
    pendingLeaveRequests,
  };
}

export async function getDashboardStats(
  role: UserRole,
  options: {
    tenantId: string | null;
    userId: string;
    employeeId?: string | null;
  }
): Promise<DashboardStat[]> {
  if (role === "SYSTEM_ADMIN") {
    const metrics = await getSystemDashboardMetrics();
    return [
      {
        label: "Active Tenants",
        value: String(metrics.activeTenants),
        hint: "Companies on the platform",
      },
      {
        label: "Total Users",
        value: String(metrics.totalUsers),
        hint: "Active portal accounts",
      },
      {
        label: "Total Employees",
        value: String(metrics.totalEmployees),
        hint: "Across all tenants",
      },
      {
        label: "Pending Leave",
        value: String(metrics.pendingLeaveRequests),
        hint: "Awaiting approval globally",
      },
    ];
  }

  if (!options.tenantId) {
    return [
      { label: "No tenant", value: "—", hint: "Select a company context" },
      { label: "—", value: "—", hint: "" },
      { label: "—", value: "—", hint: "" },
      { label: "—", value: "—", hint: "" },
    ];
  }

  const tenantId = options.tenantId;

  if (role === "EMPLOYEE") {
    if (!options.employeeId) {
      return [
        { label: "Upcoming Shifts", value: "0", hint: "Link your employee profile" },
        { label: "Open Shifts", value: "0", hint: "Available to claim" },
        { label: "Hours This Week", value: "0h", hint: "From time punches" },
        { label: "Shifts Today", value: "0", hint: "On your schedule today" },
      ];
    }

    const metrics = await getEmployeeDashboardMetrics(tenantId, options.employeeId);
    return [
      {
        label: "Upcoming Shifts",
        value: String(metrics.upcomingShifts),
        hint: "Assigned in the next 7 days",
      },
      {
        label: "Open Shifts",
        value: String(metrics.openShifts),
        hint: "Available to claim",
      },
      {
        label: "Hours This Week",
        value: metrics.hoursThisWeekLabel,
        hint: "From time punches",
      },
      {
        label: "Shifts Today",
        value: String(metrics.shiftsToday),
        hint: "On your schedule today",
      },
    ];
  }

  const scopeEmployeeIds =
    role === "SUPERVISOR"
      ? await resolveTeamEmployeeIds(tenantId, options.userId)
      : undefined;

  const metrics = await getOperationsDashboardMetrics(tenantId, {
    scopeEmployeeIds,
  });

  const onDutyLabel =
    role === "SUPERVISOR" ? "Team On Duty" : "Employees On Duty";

  const stats: DashboardStat[] = [
    {
      label: onDutyLabel,
      value: String(metrics.employeesOnDuty),
      hint: "Currently clocked in",
      href: "/dashboard/live-gps",
    },
    {
      label: "Late Arrivals Today",
      value: String(metrics.lateArrivalsToday),
      hint: "Clocked in after scheduled start",
      variant: metrics.lateArrivalsToday > 0 ? "warning" : "default",
      href: "/dashboard/timecard",
    },
    {
      label: "Open Shifts",
      value: String(metrics.openShifts),
      hint: "Active marketplace postings",
      href: "/dashboard/marketplace",
    },
    {
      label: "Pending Leave",
      value: String(metrics.pendingLeaveRequests),
      hint: "Awaiting supervisor approval",
      variant: metrics.pendingLeaveRequests > 0 ? "warning" : "default",
      href: "/dashboard/leave/approvals",
    },
    {
      label: "Draft Shifts",
      value: String(metrics.draftShiftsThisWeek),
      hint: "Unpublished shifts this week",
      variant: metrics.draftShiftsThisWeek > 0 ? "warning" : "default",
      href: "/dashboard/scheduling",
    },
    {
      label: "Vehicle Issues",
      value: String(metrics.vehiclesFlaggedMaintenance),
      hint: "Maintenance flags, defects & PM due",
      variant: metrics.vehiclesFlaggedMaintenance > 0 ? "warning" : "default",
      href: "/dashboard/vehicles",
    },
  ];

  if (role === "COMPANY_ADMIN") {
    stats.push({
      label: "License Alerts",
      value: String(metrics.licenseComplianceAlerts),
      hint: "Expired or expiring within 90 days",
      variant: metrics.licenseComplianceAlerts > 0 ? "warning" : "default",
      href: "/dashboard/reports",
    });
    stats.push({
      label: "Document Expiry",
      value: String(metrics.documentExpiryAlerts),
      hint: "Approved HR documents expiring within 90 days",
      variant: metrics.documentExpiryAlerts > 0 ? "warning" : "default",
      href: "/dashboard/reports",
    });
  }

  return stats;
}
