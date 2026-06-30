import type { TimePunchRecord } from "@/lib/attendance/types";
import type { TimePunchType } from "@/generated/prisma/client";

export type DayPunchMetrics = {
  clockIn: Date | null;
  clockOut: Date | null;
  breakMinutes: number;
  minutesWorked: number;
  isOpen: boolean;
};

/** Sums worked minutes from ordered punch events (excludes break time). */
export function computeDayPunchMetrics(
  punches: TimePunchRecord[],
  options?: { now?: Date }
): DayPunchMetrics {
  const now = options?.now ?? new Date();
  const sorted = [...punches].sort(
    (a, b) => new Date(a.punchedAt).getTime() - new Date(b.punchedAt).getTime()
  );

  let clockIn: Date | null = null;
  let clockOut: Date | null = null;
  let breakMinutes = 0;
  let breakStart: Date | null = null;
  let segmentStart: Date | null = null;
  let minutesWorked = 0;

  for (const punch of sorted) {
    const at = new Date(punch.punchedAt);

    switch (punch.type as TimePunchType) {
      case "CLOCK_IN":
        clockIn = clockIn ?? at;
        segmentStart = at;
        break;
      case "BREAK_START":
        if (segmentStart) {
          minutesWorked += (at.getTime() - segmentStart.getTime()) / 60_000;
          segmentStart = null;
        }
        breakStart = at;
        break;
      case "BREAK_END":
        if (breakStart) {
          breakMinutes += (at.getTime() - breakStart.getTime()) / 60_000;
          breakStart = null;
        }
        segmentStart = at;
        break;
      case "CLOCK_OUT":
        clockOut = at;
        if (segmentStart) {
          minutesWorked += (at.getTime() - segmentStart.getTime()) / 60_000;
          segmentStart = null;
        }
        break;
    }
  }

  const isOpen = segmentStart !== null;
  if (isOpen && segmentStart) {
    minutesWorked += (now.getTime() - segmentStart.getTime()) / 60_000;
  }

  return {
    clockIn,
    clockOut,
    breakMinutes: Math.round(breakMinutes),
    minutesWorked: Math.max(0, Math.round(minutesWorked)),
    isOpen,
  };
}

export function formatMinutesAsHours(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseMonthParam(month: string): { year: number; monthIndex: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) {
    throw new Error("Invalid month format");
  }
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) {
    throw new Error("Invalid month");
  }
  return { year, monthIndex };
}

export function getMonthDateRange(month: string): { start: Date; end: Date; daysInMonth: number } {
  const { year, monthIndex } = parseMonthParam(month);
  const start = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  const end = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);
  const daysInMonth = end.getDate();
  return { start, end, daysInMonth };
}

export function currentMonthParam(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
