import { STANDARD_HOURS_PER_LEAVE_DAY } from "@/lib/leave/types";

export function parseLeaveDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    throw new Error("Invalid date format");
  }
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid date");
  }
  return date;
}

export function toLeaveDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Inclusive calendar days between two dates. */
export function countLeaveDays(startDate: Date, endDate: Date): number {
  const start = new Date(startDate);
  const end = new Date(endDate);
  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);

  if (end < start) return 0;

  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.floor((end.getTime() - start.getTime()) / msPerDay) + 1;
}

export function calculateLeaveTotalHours(startDate: Date, endDate: Date): number {
  return countLeaveDays(startDate, endDate) * STANDARD_HOURS_PER_LEAVE_DAY;
}

export function datesOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date
): boolean {
  const startA = new Date(aStart);
  const endA = new Date(aEnd);
  const startB = new Date(bStart);
  const endB = new Date(bEnd);
  startA.setHours(0, 0, 0, 0);
  endA.setHours(23, 59, 59, 999);
  startB.setHours(0, 0, 0, 0);
  endB.setHours(23, 59, 59, 999);
  return startA <= endB && endA >= startB;
}
