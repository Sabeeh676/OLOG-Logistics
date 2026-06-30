import type { ShiftRecord } from "@/lib/shifts/types";

export const SNAP_MINUTES = 30;
export const TIMELINE_START_MINUTES = 6 * 60;
export const TIMELINE_END_MINUTES = 22 * 60;
export const TIMELINE_TOTAL_MINUTES = TIMELINE_END_MINUTES - TIMELINE_START_MINUTES;
export const MIN_SHIFT_MINUTES = 30;
export const PIXELS_PER_HOUR = 48;

export function snapMinutes(minutes: number): number {
  return Math.round(minutes / SNAP_MINUTES) * SNAP_MINUTES;
}

export function minutesFromMidnight(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function startOfCalendarDay(date: Date): Date {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

export function setTimeOnDay(day: Date, minutes: number): Date {
  const result = startOfCalendarDay(day);
  const clamped = Math.max(
    TIMELINE_START_MINUTES,
    Math.min(TIMELINE_END_MINUTES - MIN_SHIFT_MINUTES, snapMinutes(minutes))
  );
  result.setMinutes(clamped);
  return result;
}

export function shiftDurationMinutes(start: Date, end: Date): number {
  return Math.max(MIN_SHIFT_MINUTES, Math.round((end.getTime() - start.getTime()) / 60_000));
}

export function moveShiftToDay(
  shift: Pick<ShiftRecord, "startTime" | "endTime">,
  targetDay: Date
): { startTime: string; endTime: string } {
  const currentStart = new Date(shift.startTime);
  const currentEnd = new Date(shift.endTime);
  const duration = shiftDurationMinutes(currentStart, currentEnd);

  const newStart = setTimeOnDay(targetDay, minutesFromMidnight(currentStart));
  const newEnd = new Date(newStart.getTime() + duration * 60_000);

  return {
    startTime: newStart.toISOString(),
    endTime: newEnd.toISOString(),
  };
}

export function moveShiftByMinutes(
  shift: Pick<ShiftRecord, "startTime" | "endTime">,
  deltaMinutes: number
): { startTime: string; endTime: string } {
  const currentStart = new Date(shift.startTime);
  const currentEnd = new Date(shift.endTime);
  const duration = shiftDurationMinutes(currentStart, currentEnd);

  let startMinutes = snapMinutes(minutesFromMidnight(currentStart) + deltaMinutes);
  startMinutes = Math.max(
    TIMELINE_START_MINUTES,
    Math.min(TIMELINE_END_MINUTES - duration, startMinutes)
  );

  const day = startOfCalendarDay(currentStart);
  const newStart = setTimeOnDay(day, startMinutes);
  const newEnd = new Date(newStart.getTime() + duration * 60_000);

  return {
    startTime: newStart.toISOString(),
    endTime: newEnd.toISOString(),
  };
}

export function resizeShiftEnd(
  shift: Pick<ShiftRecord, "startTime" | "endTime">,
  endMinutes: number
): { startTime: string; endTime: string } {
  const currentStart = new Date(shift.startTime);
  const day = startOfCalendarDay(currentStart);
  const startMinutes = minutesFromMidnight(currentStart);

  const snappedEnd = snapMinutes(endMinutes);
  const clampedEnd = Math.max(
    startMinutes + MIN_SHIFT_MINUTES,
    Math.min(TIMELINE_END_MINUTES, snappedEnd)
  );

  const newStart = setTimeOnDay(day, startMinutes);
  const newEnd = setTimeOnDay(day, clampedEnd);

  return {
    startTime: newStart.toISOString(),
    endTime: newEnd.toISOString(),
  };
}

export function timelineTopPercent(start: Date): number {
  const minutes = minutesFromMidnight(start) - TIMELINE_START_MINUTES;
  return (minutes / TIMELINE_TOTAL_MINUTES) * 100;
}

export function timelineHeightPercent(start: Date, end: Date): number {
  const duration = shiftDurationMinutes(start, end);
  return (duration / TIMELINE_TOTAL_MINUTES) * 100;
}

export function minutesFromTimelineY(
  yPx: number,
  gridHeightPx: number,
  day: Date
): number {
  const ratio = Math.max(0, Math.min(1, yPx / gridHeightPx));
  const minutes = TIMELINE_START_MINUTES + ratio * TIMELINE_TOTAL_MINUTES;
  return snapMinutes(minutes);
}

export function isShiftDraggable(status: ShiftRecord["status"]): boolean {
  return status === "UNASSIGNED" || status === "ASSIGNED";
}

export function formatTimelineHour(minutes: number): string {
  const hours24 = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;
  return mins === 0 ? `${hours12} ${period}` : `${hours12}:${String(mins).padStart(2, "0")} ${period}`;
}
