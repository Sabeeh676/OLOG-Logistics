const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "short",
  day: "numeric",
};

const TIME_FORMAT: Intl.DateTimeFormatOptions = {
  hour: "numeric",
  minute: "2-digit",
};

const WEEKDAY_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: "short",
};

const MONTH_DAY_FORMAT: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
};

/** Fixed locale so server and client render identical date strings. */
export const APP_LOCALE = "en-US";

export function formatAppDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(APP_LOCALE, DATE_FORMAT);
}

export function formatAppTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString(APP_LOCALE, TIME_FORMAT);
}

export function formatAppWeekday(value: Date): string {
  return value.toLocaleDateString(APP_LOCALE, WEEKDAY_FORMAT);
}

export function formatAppMonthDay(value: Date): string {
  return value.toLocaleDateString(APP_LOCALE, MONTH_DAY_FORMAT);
}

export function formatAppDateRange(start: Date, end: Date): string {
  return `${start.toLocaleDateString(APP_LOCALE, MONTH_DAY_FORMAT)} – ${end.toLocaleDateString(APP_LOCALE, {
    month: "short",
    day: "numeric",
    year: "numeric",
  })}`;
}

export function formatAppShiftTimeRange(startTime: string, endTime: string): string {
  const start = new Date(startTime);
  const end = new Date(endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "—";

  const dateLabel = start.toLocaleDateString(APP_LOCALE, DATE_FORMAT);
  return `${dateLabel} · ${formatAppTime(start)} – ${formatAppTime(end)}`;
}
