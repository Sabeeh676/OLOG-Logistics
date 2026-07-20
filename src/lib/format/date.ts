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

/** Format a stored HH:mm clock value (e.g. 17:00 → 5:00 PM). */
export function formatAppClockTime(hhmm: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return hhmm;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return hhmm;
  return formatAppTime(new Date(2000, 0, 1, hours, minutes));
}

export function formatAppClockTimeRange(startHHmm: string, endHHmm: string): string {
  return `${formatAppClockTime(startHHmm)} – ${formatAppClockTime(endHHmm)}`;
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
