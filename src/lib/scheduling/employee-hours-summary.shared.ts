import { formatMinutesAsHours } from "@/lib/attendance/hours";
import { getWeekStart } from "@/lib/shifts/types";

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

function shiftNetHours(input: {
  startTime: Date;
  endTime: Date;
  breakMinutes?: number | null;
}): number {
  const ms = input.endTime.getTime() - input.startTime.getTime();
  const hours = ms / (1000 * 60 * 60);
  const breakHours = (input.breakMinutes ?? 0) / 60;
  return Math.max(0, hours - breakHours);
}

export function emptyEmployeeHoursSummary(
  employeeId: string
): EmployeeHoursSummary {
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
    shiftNetHours({
      startTime: new Date(input.startTime),
      endTime: new Date(input.endTime),
      breakMinutes: input.breakMinutes ?? 0,
    })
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
      ...(summaries[employeeId] ?? emptyEmployeeHoursSummary(employeeId)),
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
