import {
  computeDayPunchMetrics,
  formatMinutesAsHours,
  toDateKey,
} from "@/lib/attendance/hours";
import { serializeTimePunch } from "@/lib/attendance/types";
import { sumShiftHours } from "@/lib/shifts/hours-compliance";
import { getWeekStart } from "@/lib/shifts/types";
import { prisma } from "@/lib/prisma";

export type EmployeeHoursSummary = {
  employeeId: string;
  weekWorkedMinutes: number;
  weekAssignedMinutes: number;
  last7WorkedMinutes: number;
  last7AssignedMinutes: number;
};

export type EmployeeHoursSummaryMap = Record<string, EmployeeHoursSummary>;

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

function hoursToMinutes(hours: number): number {
  return Math.max(0, Math.round(hours * 60));
}

function emptySummary(employeeId: string): EmployeeHoursSummary {
  return {
    employeeId,
    weekWorkedMinutes: 0,
    weekAssignedMinutes: 0,
    last7WorkedMinutes: 0,
    last7AssignedMinutes: 0,
  };
}

/** "37h 37m / 39h" style label for schedule employee rows. */
export function formatWorkedAssignedPair(
  workedMinutes: number,
  assignedMinutes: number
): string {
  return `${formatMinutesAsHours(workedMinutes)} / ${formatMinutesAsHours(assignedMinutes)}`;
}

export function shiftAssignedMinutes(input: {
  startTime: string | Date;
  endTime: string | Date;
  breakMinutes?: number | null;
}): number {
  return hoursToMinutes(
    sumShiftHours([
      {
        startTime: new Date(input.startTime),
        endTime: new Date(input.endTime),
        breakMinutes: input.breakMinutes ?? 0,
      },
    ])
  );
}

/**
 * Recompute assigned minutes from in-memory shifts (after schedule edits).
 * Worked minutes are kept from the server-loaded summary.
 */
export function mergeAssignedHoursFromShifts(
  employeeIds: string[],
  summaries: EmployeeHoursSummaryMap,
  shifts: Array<{
    assignedEmployeeId: string | null;
    startTime: string;
    endTime: string;
    breakMinutes?: number | null;
    status: string;
  }>,
  now = new Date()
): EmployeeHoursSummaryMap {
  const weekStart = getWeekStart(now);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const last7Start = startOfDay(now);
  last7Start.setDate(last7Start.getDate() - 6);
  const last7End = endOfDay(now);

  const next: EmployeeHoursSummaryMap = {};
  for (const employeeId of employeeIds) {
    next[employeeId] = {
      ...(summaries[employeeId] ?? emptySummary(employeeId)),
      weekAssignedMinutes: 0,
      last7AssignedMinutes: 0,
    };
  }

  for (const shift of shifts) {
    if (!shift.assignedEmployeeId) continue;
    if (shift.status === "CANCELLED" || shift.status === "UNASSIGNED") continue;

    const row = next[shift.assignedEmployeeId];
    if (!row) continue;

    const start = new Date(shift.startTime);
    const minutes = shiftAssignedMinutes(shift);

    if (start >= weekStart && start < weekEnd) {
      row.weekAssignedMinutes += minutes;
    }
    if (start >= last7Start && start <= last7End) {
      row.last7AssignedMinutes += minutes;
    }
  }

  return next;
}

/** Server-side worked + assigned hours for current week and last 7 days. */
export async function loadEmployeeHoursSummaries(
  tenantId: string,
  employeeIds: string[],
  now = new Date()
): Promise<EmployeeHoursSummaryMap> {
  const result: EmployeeHoursSummaryMap = {};
  for (const employeeId of employeeIds) {
    result[employeeId] = emptySummary(employeeId);
  }

  if (employeeIds.length === 0) {
    return result;
  }

  const weekStart = getWeekStart(now);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const last7Start = startOfDay(now);
  last7Start.setDate(last7Start.getDate() - 6);
  const last7End = endOfDay(now);

  const rangeStart =
    weekStart.getTime() < last7Start.getTime() ? weekStart : last7Start;
  const rangeEnd = weekEnd.getTime() > last7End.getTime() ? weekEnd : last7End;

  const [shifts, punches] = await Promise.all([
    prisma.shift.findMany({
      where: {
        tenantId,
        employeeId: { in: employeeIds },
        status: { in: ["ASSIGNED", "COMPLETED"] },
        startTime: { gte: rangeStart, lt: rangeEnd },
      },
      select: {
        employeeId: true,
        startTime: true,
        endTime: true,
        breakMinutes: true,
      },
    }),
    prisma.timePunch.findMany({
      where: {
        tenantId,
        employeeId: { in: employeeIds },
        punchedAt: { gte: rangeStart, lte: rangeEnd },
      },
      orderBy: { punchedAt: "asc" },
    }),
  ]);

  for (const shift of shifts) {
    if (!shift.employeeId) continue;
    const row = result[shift.employeeId];
    if (!row) continue;

    const minutes = hoursToMinutes(
      sumShiftHours([
        {
          startTime: shift.startTime,
          endTime: shift.endTime,
          breakMinutes: shift.breakMinutes,
        },
      ])
    );

    if (shift.startTime >= weekStart && shift.startTime < weekEnd) {
      row.weekAssignedMinutes += minutes;
    }
    if (shift.startTime >= last7Start && shift.startTime <= last7End) {
      row.last7AssignedMinutes += minutes;
    }
  }

  const punchesByEmployeeDay = new Map<string, ReturnType<typeof serializeTimePunch>[]>();
  for (const punch of punches) {
    const key = `${punch.employeeId}|${toDateKey(punch.punchedAt)}`;
    const list = punchesByEmployeeDay.get(key) ?? [];
    list.push(serializeTimePunch(punch));
    punchesByEmployeeDay.set(key, list);
  }

  for (const [key, dayPunches] of punchesByEmployeeDay) {
    const [employeeId, dateKey] = key.split("|");
    const row = result[employeeId];
    if (!row) continue;

    const metrics = computeDayPunchMetrics(dayPunches, { now });
    const dayStart = startOfDay(new Date(`${dateKey}T12:00:00`));

    if (dayStart >= weekStart && dayStart < weekEnd) {
      row.weekWorkedMinutes += metrics.minutesWorked;
    }
    if (dayStart >= last7Start && dayStart <= last7End) {
      row.last7WorkedMinutes += metrics.minutesWorked;
    }
  }

  return result;
}
