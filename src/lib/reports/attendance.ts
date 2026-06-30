import type { GeofenceStatus } from "@/generated/prisma/client";
import {
  computeDayPunchMetrics,
  formatMinutesAsHours,
  toDateKey,
} from "@/lib/attendance/hours";
import {
  GEOFENCE_STATUS_LABELS,
  serializeTimePunch,
} from "@/lib/attendance/types";
import {
  PUNCTUALITY_LABELS,
  resolvePunctuality,
  type PunctualityStatus,
} from "@/lib/attendance/punctuality";
import { formatFullName } from "@/lib/employees/types";
import { isValidTenantId } from "@/lib/audit/request-meta";
import { prisma } from "@/lib/prisma";
import {
  employeeWhereFromScope,
  shiftWhereFromScope,
  type ReportScope,
} from "@/lib/reports/scope";

export type AttendanceReportRow = {
  date: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  punctuality: PunctualityStatus;
  punctualityLabel: string;
  latenessMinutes: number | null;
  scheduledStart: string | null;
  clockIn: string | null;
  hoursWorked: string;
  location: string | null;
  geofenceStatus: GeofenceStatus | null;
  geofenceLabel: string;
  distanceMeters: number | null;
};

export type AttendanceReportResult = {
  startDate: string;
  endDate: string;
  rows: AttendanceReportRow[];
  summary: {
    scheduledShifts: number;
    onTime: number;
    late: number;
    absent: number;
    incomplete: number;
  };
};

function parseRangeBounds(startDate: string, endDate: string) {
  return {
    start: new Date(`${startDate}T00:00:00`),
    end: new Date(`${endDate}T23:59:59.999`),
  };
}

export async function getAttendanceReport(
  tenantId: string,
  startDate: string,
  endDate: string,
  scope: ReportScope = {}
): Promise<AttendanceReportResult> {
  if (!isValidTenantId(tenantId)) {
    return {
      startDate,
      endDate,
      rows: [],
      summary: { scheduledShifts: 0, onTime: 0, late: 0, absent: 0, incomplete: 0 },
    };
  }

  const { start, end } = parseRangeBounds(startDate, endDate);
  const now = new Date();
  const todayKey = toDateKey(now);

  const [employees, shifts, punchesRaw] = await Promise.all([
    prisma.employee.findMany({
      where: { tenantId, isActive: true, ...employeeWhereFromScope(scope) },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        employeeCode: true,
      },
    }),
    prisma.shift.findMany({
      where: {
        tenantId,
        employeeId: { not: null },
        status: { in: ["ASSIGNED", "COMPLETED"] },
        startTime: { gte: start, lte: end },
        ...shiftWhereFromScope(scope),
      },
      select: {
        id: true,
        employeeId: true,
        startTime: true,
        endTime: true,
        locationName: true,
      },
      orderBy: { startTime: "asc" },
    }),
    prisma.timePunch.findMany({
      where: {
        tenantId,
        punchedAt: { gte: start, lte: end },
      },
      orderBy: { punchedAt: "asc" },
    }),
  ]);

  const scopedEmployeeIds = scope.departmentId
    ? new Set(employees.map((employee) => employee.id))
    : null;
  const punchesFiltered = scopedEmployeeIds
    ? punchesRaw.filter((punch) => scopedEmployeeIds.has(punch.employeeId))
    : punchesRaw;

  const employeeById = new Map(employees.map((employee) => [employee.id, employee]));

  const punchesByEmployeeDate = new Map<string, Map<string, ReturnType<typeof serializeTimePunch>[]>>();
  for (const punch of punchesFiltered.map(serializeTimePunch)) {
    const dateKey = toDateKey(new Date(punch.punchedAt));
    const byDate = punchesByEmployeeDate.get(punch.employeeId) ?? new Map();
    const list = byDate.get(dateKey) ?? [];
    list.push(punch);
    byDate.set(dateKey, list);
    punchesByEmployeeDate.set(punch.employeeId, byDate);
  }

  const rows: AttendanceReportRow[] = [];
  let onTime = 0;
  let late = 0;
  let absent = 0;
  let incomplete = 0;

  for (const shift of shifts) {
    if (!shift.employeeId) continue;
    const employee = employeeById.get(shift.employeeId);
    if (!employee) continue;

    const dateKey = toDateKey(shift.startTime);
    const isToday = dateKey === todayKey;
    const dayPunches =
      punchesByEmployeeDate.get(shift.employeeId)?.get(dateKey) ?? [];

    const metrics = computeDayPunchMetrics(dayPunches, {
      now: isToday ? now : undefined,
    });

    const { status, latenessMinutes } = resolvePunctuality({
      scheduledStart: shift.startTime,
      scheduledEnd: shift.endTime,
      metrics,
      isFutureDay: false,
      isToday,
      now,
    });

    if (status === "ON_TIME") onTime += 1;
    if (status === "LATE") late += 1;
    if (status === "ABSENT") absent += 1;
    if (status === "INCOMPLETE") incomplete += 1;

    const clockInPunch =
      dayPunches.find((p) => p.type === "CLOCK_IN" && p.shiftId === shift.id) ??
      dayPunches.find((p) => p.type === "CLOCK_IN");
    const geofenceStatus = clockInPunch?.geofenceStatus ?? null;
    const distanceMeters = clockInPunch?.distanceMeters ?? null;
    const geofenceLabel =
      geofenceStatus != null
        ? GEOFENCE_STATUS_LABELS[geofenceStatus]
        : "—";

    rows.push({
      date: dateKey,
      employeeId: employee.id,
      employeeName: formatFullName(employee.firstName, employee.lastName),
      employeeCode: employee.employeeCode,
      punctuality: status,
      punctualityLabel: PUNCTUALITY_LABELS[status],
      latenessMinutes,
      scheduledStart: shift.startTime.toISOString(),
      clockIn: metrics.clockIn?.toISOString() ?? null,
      hoursWorked: formatMinutesAsHours(metrics.minutesWorked),
      location: shift.locationName,
      geofenceStatus,
      geofenceLabel,
      distanceMeters,
    });
  }

  rows.sort((a, b) => {
    const dateCompare = b.date.localeCompare(a.date);
    if (dateCompare !== 0) return dateCompare;
    return a.employeeName.localeCompare(b.employeeName);
  });

  return {
    startDate,
    endDate,
    rows,
    summary: {
      scheduledShifts: rows.length,
      onTime,
      late,
      absent,
      incomplete,
    },
  };
}

export function attendanceReportToCsv(report: AttendanceReportResult): string {
  const header =
    "Date,Employee Code,Employee Name,Status,Late Minutes,Scheduled Start,Clock In,Hours Worked,Location,Geofence Status,Distance (m)";
  const lines = report.rows.map((row) =>
    [
      row.date,
      row.employeeCode,
      `"${row.employeeName.replace(/"/g, '""')}"`,
      row.punctualityLabel,
      row.latenessMinutes ?? "",
      row.scheduledStart ?? "",
      row.clockIn ?? "",
      row.hoursWorked,
      row.location ? `"${row.location.replace(/"/g, '""')}"` : "",
      row.geofenceStatus ?? "",
      row.distanceMeters ?? "",
    ].join(",")
  );
  return [header, ...lines].join("\n");
}
