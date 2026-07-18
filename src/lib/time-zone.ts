export type CalendarDateParts = {
  year: number;
  month: number;
  day: number;
};

const DATE_PARTS_FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function datePartsFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = DATE_PARTS_FORMATTERS.get(timeZone);
  if (cached) return cached;

  const formatter = new Intl.DateTimeFormat("en-US-u-hc-h23", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  DATE_PARTS_FORMATTERS.set(timeZone, formatter);
  return formatter;
}

function numericParts(date: Date, timeZone: string) {
  const parts = datePartsFormatter(timeZone).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));

  return {
    year: Number(values.get("year")),
    month: Number(values.get("month")),
    day: Number(values.get("day")),
    hour: Number(values.get("hour")),
    minute: Number(values.get("minute")),
    second: Number(values.get("second")),
  };
}

/** Reject aliases/garbage that Intl cannot use as an IANA time zone. */
export function isValidTimeZone(value: string): boolean {
  if (!value || value.length > 100) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

export function dateKeyInTimeZone(date: Date, timeZone: string): string {
  const parts = numericParts(date, timeZone);
  return `${String(parts.year).padStart(4, "0")}-${String(parts.month).padStart(
    2,
    "0"
  )}-${String(parts.day).padStart(2, "0")}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export function weekdayForDateKey(dateKey: string): number {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/**
 * Convert a wall-clock date/time in an IANA zone into a real UTC instant.
 * Iteration handles DST offsets without depending on the server's local zone.
 */
export function zonedDateTimeToUtc(
  dateKey: string,
  minutesFromMidnight: number,
  timeZone: string
): Date {
  if (!isValidTimeZone(timeZone)) {
    throw new Error("Invalid IANA time zone.");
  }

  const [year, month, day] = dateKey.split("-").map(Number);
  const hour = Math.floor(minutesFromMidnight / 60);
  const minute = minutesFromMidnight % 60;
  const desiredWallClock = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let candidate = desiredWallClock;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const represented = numericParts(new Date(candidate), timeZone);
    const representedWallClock = Date.UTC(
      represented.year,
      represented.month - 1,
      represented.day,
      represented.hour,
      represented.minute,
      represented.second,
      0
    );
    const correction = desiredWallClock - representedWallClock;
    candidate += correction;
    if (correction === 0) break;
  }

  return new Date(candidate);
}
