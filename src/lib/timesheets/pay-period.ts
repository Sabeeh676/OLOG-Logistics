import { getWeekStart } from "@/lib/shifts/types";

export type PayPeriodBounds = {
  periodStart: Date;
  periodEnd: Date;
  periodStartKey: string;
};

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Weekly pay period: Sunday 00:00 through Saturday 23:59:59. */
export function getPayPeriodBounds(anchor: Date = new Date()): PayPeriodBounds {
  const periodStart = getWeekStart(anchor);
  const periodEnd = new Date(periodStart);
  periodEnd.setDate(periodStart.getDate() + 6);
  periodEnd.setHours(23, 59, 59, 999);

  return {
    periodStart,
    periodEnd,
    periodStartKey: toDateKey(periodStart),
  };
}

export function parsePeriodStartParam(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    throw new Error("Invalid period start format");
  }
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid period start date");
  }
  return getPayPeriodBounds(date).periodStart;
}

export function parsePayrollDateParam(value: string): Date {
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

export function normalizePayrollRange(periodStart: string, periodEnd: string) {
  const start = parsePayrollDateParam(periodStart);
  const end = parsePayrollDateParam(periodEnd);
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);

  if (end < start) {
    throw new Error("Pay period end must be on or after the start date.");
  }

  return { periodStart: start, periodEnd: end };
}

export function toDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getDaysInPeriod(periodStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(periodStart);
    day.setDate(periodStart.getDate() + index);
    day.setHours(12, 0, 0, 0);
    return day;
  });
}
