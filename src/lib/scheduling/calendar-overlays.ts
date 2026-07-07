import type { AvailabilityKind } from "@/generated/prisma/client";
import type { AvailabilityRecord } from "@/lib/availability/types";
import { datesOverlap, toLeaveDateKey } from "@/lib/leave/hours";
import { LEAVE_TYPE_LABELS, type LeaveRequestRecord } from "@/lib/leave/types";
import {
  TIMELINE_END_MINUTES,
  TIMELINE_START_MINUTES,
} from "@/lib/shifts/drag-scheduling";
import { isSameCalendarDay } from "@/lib/shifts/types";
import {
  hasWorkedOnDay,
  type SchedulingWorkOverrides,
} from "@/lib/scheduling/work-overrides.shared";

export type ScheduleOverlayKind = "leave" | "unavailable";

export type ScheduleOverlayBlock = {
  id: string;
  kind: ScheduleOverlayKind;
  employeeId: string;
  employeeName: string;
  day: Date;
  startMinutes: number;
  endMinutes: number;
  label: string;
  notes: string | null;
};

export type ScheduleConflict = {
  kind: ScheduleOverlayKind;
  shortLabel: string;
  message: string;
};

function minutesOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number
): boolean {
  return startA < endB && startB < endA;
}

function dateOnly(value: Date | string): string {
  if (typeof value === "string") {
    return value.slice(0, 10);
  }
  return toLeaveDateKey(value);
}

function shiftMinutes(startTime: Date, endTime: Date): {
  dayOfWeek: number;
  startMinutes: number;
  endMinutes: number;
  calendarDate: string;
} {
  return {
    dayOfWeek: startTime.getDay(),
    startMinutes: startTime.getHours() * 60 + startTime.getMinutes(),
    endMinutes: endTime.getHours() * 60 + endTime.getMinutes(),
    calendarDate: toLeaveDateKey(startTime),
  };
}

type AvailabilityRow = {
  kind: AvailabilityKind;
  isRecurring: boolean;
  daysOfWeek: number[];
  specificDate: Date | string | null;
  endDate: Date | string | null;
  startMinutes: number;
  endMinutes: number;
  isActive: boolean;
};

/** Shared with server-side availability conflict checks. */
export function availabilityAppliesToShift(
  row: AvailabilityRow,
  startTime: Date,
  endTime: Date
): boolean {
  if (!row.isActive || row.kind !== "UNAVAILABLE") {
    return false;
  }

  const shift = shiftMinutes(startTime, endTime);

  if (row.isRecurring) {
    if (!row.daysOfWeek.includes(shift.dayOfWeek)) {
      return false;
    }
    return minutesOverlap(
      shift.startMinutes,
      shift.endMinutes,
      row.startMinutes,
      row.endMinutes
    );
  }

  if (!row.specificDate) {
    return false;
  }

  const from = dateOnly(row.specificDate);
  const to = row.endDate ? dateOnly(row.endDate) : from;
  if (shift.calendarDate < from || shift.calendarDate > to) {
    return false;
  }

  return minutesOverlap(
    shift.startMinutes,
    shift.endMinutes,
    row.startMinutes,
    row.endMinutes
  );
}

function leaveAppliesToDay(
  request: Pick<LeaveRequestRecord, "startDate" | "endDate">,
  day: Date
): boolean {
  const dayStart = new Date(day);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(day);
  dayEnd.setHours(23, 59, 59, 999);

  return datesOverlap(
    parseLeaveDay(request.startDate),
    parseLeaveDay(request.endDate),
    dayStart,
    dayEnd
  );
}

function parseLeaveDay(value: string): Date {
  const date = new Date(`${value}T00:00:00`);
  date.setHours(0, 0, 0, 0);
  return date;
}

function clipToTimeline(startMinutes: number, endMinutes: number): {
  startMinutes: number;
  endMinutes: number;
} | null {
  const start = Math.max(startMinutes, TIMELINE_START_MINUTES);
  const end = Math.min(endMinutes, TIMELINE_END_MINUTES);
  if (end <= start) return null;
  return { startMinutes: start, endMinutes: end };
}

export function buildOverlayBlocksForDay(
  day: Date,
  availability: AvailabilityRecord[],
  leave: LeaveRequestRecord[],
  workOverrides?: SchedulingWorkOverrides
): ScheduleOverlayBlock[] {
  const blocks: ScheduleOverlayBlock[] = [];
  const dayKey = toLeaveDateKey(day);

  for (const request of leave) {
    if (!leaveAppliesToDay(request, day)) continue;

    const employeeName = `${request.employee.firstName} ${request.employee.lastName}`.trim();
    blocks.push({
      id: `leave-${request.id}-${dayKey}`,
      kind: "leave",
      employeeId: request.employeeId,
      employeeName,
      day,
      startMinutes: TIMELINE_START_MINUTES,
      endMinutes: TIMELINE_END_MINUTES,
      label: LEAVE_TYPE_LABELS[request.leaveType],
      notes: request.reason,
    });
  }

  for (const row of availability) {
    if (!row.isActive || row.kind !== "UNAVAILABLE") continue;
    if (hasWorkedOnDay(workOverrides, row.employeeId, day)) continue;

    let applies = false;
    const startMinutes = row.startMinutes;
    const endMinutes = row.endMinutes;

    if (row.isRecurring) {
      if (!row.daysOfWeek.includes(day.getDay())) continue;
      applies = true;
    } else if (row.specificDate) {
      const from = row.specificDate;
      const to = row.endDate ?? row.specificDate;
      if (dayKey < from || dayKey > to) continue;
      applies = true;
    }

    if (!applies) continue;

    const clipped = clipToTimeline(startMinutes, endMinutes);
    if (!clipped) continue;

    blocks.push({
      id: `avail-${row.id}-${dayKey}`,
      kind: "unavailable",
      employeeId: row.employeeId,
      employeeName: row.employeeName ?? "Employee",
      day,
      startMinutes: clipped.startMinutes,
      endMinutes: clipped.endMinutes,
      label: "Unavailable",
      notes: row.notes,
    });
  }

  return blocks.sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === "leave" ? -1 : 1;
    }
    return a.startMinutes - b.startMinutes;
  });
}

export function getOverlayBlocksForWeek(
  weekDays: Date[],
  availability: AvailabilityRecord[],
  leave: LeaveRequestRecord[],
  workOverrides?: SchedulingWorkOverrides
): ScheduleOverlayBlock[] {
  return weekDays.flatMap((day) =>
    buildOverlayBlocksForDay(day, availability, leave, workOverrides)
  );
}

export function getShiftScheduleConflicts(
  employeeId: string | null | undefined,
  startTime: Date,
  endTime: Date,
  availability: AvailabilityRecord[],
  leave: LeaveRequestRecord[],
  options?: {
    shiftId?: string;
    workOverrides?: SchedulingWorkOverrides;
  }
): ScheduleConflict[] {
  if (!employeeId) return [];

  const conflicts: ScheduleConflict[] = [];
  const workOverrides = options?.workOverrides;
  const workedToday = hasWorkedOnDay(workOverrides, employeeId, startTime);
  const workedThisShift =
    options?.shiftId != null &&
    workOverrides?.workedShiftIds.has(options.shiftId);

  for (const request of leave) {
    if (request.employeeId !== employeeId) continue;
    const dayStart = new Date(startTime);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(endTime);
    dayEnd.setHours(23, 59, 59, 999);

    if (
      datesOverlap(
        parseLeaveDay(request.startDate),
        parseLeaveDay(request.endDate),
        dayStart,
        dayEnd
      )
    ) {
      conflicts.push({
        kind: "leave",
        shortLabel: `${LEAVE_TYPE_LABELS[request.leaveType]} leave`,
        message: `Approved ${LEAVE_TYPE_LABELS[request.leaveType].toLowerCase()} leave (${request.startDate} → ${request.endDate})`,
      });
      break;
    }
  }

  if (!workedToday && !workedThisShift) {
    const employeeAvailability = availability.filter(
      (row) => row.employeeId === employeeId && row.isActive && row.kind === "UNAVAILABLE"
    );

    for (const row of employeeAvailability) {
      if (
        availabilityAppliesToShift(
          {
            kind: row.kind,
            isRecurring: row.isRecurring,
            daysOfWeek: row.daysOfWeek,
            specificDate: row.specificDate,
            endDate: row.endDate,
            startMinutes: row.startMinutes,
            endMinutes: row.endMinutes,
            isActive: row.isActive,
          },
          startTime,
          endTime
        )
      ) {
        conflicts.push({
          kind: "unavailable",
          shortLabel: `Unavailable ${row.startTime}–${row.endTime}`,
          message: row.notes?.trim()
            ? `Marked unavailable: ${row.notes.trim()}`
            : `Marked unavailable (${row.startTime}–${row.endTime})`,
        });
        break;
      }
    }
  }

  return conflicts;
}

export function shiftHasScheduleConflict(
  shift: { id?: string; assignedEmployeeId: string | null; startTime: string; endTime: string },
  availability: AvailabilityRecord[],
  leave: LeaveRequestRecord[],
  workOverrides?: SchedulingWorkOverrides
): boolean {
  return (
    getShiftScheduleConflicts(
      shift.assignedEmployeeId,
      new Date(shift.startTime),
      new Date(shift.endTime),
      availability,
      leave,
      { shiftId: shift.id, workOverrides }
    ).length > 0
  );
}

export function buildShiftConflictMap(
  shifts: { id: string; assignedEmployeeId: string | null; startTime: string; endTime: string }[],
  availability: AvailabilityRecord[],
  leave: LeaveRequestRecord[],
  workOverrides?: SchedulingWorkOverrides
): Map<string, ScheduleConflict[]> {
  const map = new Map<string, ScheduleConflict[]>();

  for (const shift of shifts) {
    const conflicts = getShiftScheduleConflicts(
      shift.assignedEmployeeId,
      new Date(shift.startTime),
      new Date(shift.endTime),
      availability,
      leave,
      { shiftId: shift.id, workOverrides }
    );
    if (conflicts.length > 0) {
      map.set(shift.id, conflicts);
    }
  }

  return map;
}

export function formatConflictTooltip(conflicts: ScheduleConflict[]): string {
  return conflicts.map((conflict) => conflict.message).join("\n");
}

export function overlayBlocksForEmployeeOnDay(
  employeeId: string,
  day: Date,
  blocks: ScheduleOverlayBlock[]
): ScheduleOverlayBlock[] {
  return blocks.filter(
    (block) => block.employeeId === employeeId && isSameCalendarDay(block.day, day)
  );
}

export function countLeaveOnDay(day: Date, leave: LeaveRequestRecord[]): number {
  const seen = new Set<string>();
  for (const request of leave) {
    if (leaveAppliesToDay(request, day)) {
      seen.add(request.employeeId);
    }
  }
  return seen.size;
}

export function overlaysForDay(
  day: Date,
  blocks: ScheduleOverlayBlock[]
): ScheduleOverlayBlock[] {
  return blocks.filter((block) => isSameCalendarDay(block.day, day));
}

export function minutesToDateOnDay(day: Date, minutes: number): Date {
  const result = new Date(day);
  result.setHours(0, 0, 0, 0);
  result.setMinutes(minutes);
  return result;
}
