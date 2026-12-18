import { formatMealMinutes } from "@/lib/amazon-imports/meal-gap";
import type { AmazonImportItem } from "@/lib/amazon-imports/read";

/** A lunch punch pair shorter than this is marked short. */
export const LUNCH_SHORT_UNDER_MINUTES = 30;

function clockPattern(): RegExp {
  return /\d{1,2}:\d{2}\s*(?:AM|PM)?/gi;
}

export type LunchBreakStatus =
  | "ok"
  | "short"
  | "missing_clock_out"
  | "missing_clock_in"
  | "missing_times"
  | "check_times";

export type LunchBreakRow = {
  subject: string;
  clockIn: string | null;
  clockOut: string | null;
  lengthLabel: string | null;
  mealGapLabel: string | null;
  amazonMealLabel: string | null;
  status: LunchBreakStatus;
};

function clockTokens(value: string): string[] {
  return value.match(clockPattern()) ?? [];
}

function normalizeClock(token: string): string {
  const match = token.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return token.trim();
  const minute = match[2];
  const meridiem = match[3]?.toUpperCase();
  return meridiem ? `${Number(match[1])}:${minute} ${meridiem}` : `${Number(match[1])}:${minute}`;
}

function clockMinutes(token: string): number | null {
  const match = token.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (minutes > 59) return null;
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (hours === 12) hours = 0;
    if (meridiem === "PM") hours += 12;
  } else if (hours > 23) {
    return null;
  }
  return hours * 60 + minutes;
}

function lunchSubject(detail: string | null): string {
  const cleaned = (detail ?? "")
    .replace(clockPattern(), " ")
    .replace(/\b(meals?|lunch|breaks?|clock[-\s]?in|clock[-\s]?out|clock|amazon|scan|gap|longest)\b/gi, " ")
    .replace(/\b\d+\s*(?:min|minutes)\b/gi, " ")
    .replace(/[–—\-|,:/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 2 ? cleaned.slice(0, 80) : "Lunch break";
}

function lengthLabel(minutes: number): string {
  return `${minutes} min`;
}

export function buildLunchBreakRows(items: AmazonImportItem[]): LunchBreakRow[] {
  return items.map((item) => {
    const labelTimes = clockTokens(item.label);
    const times = (labelTimes.length >= 2 ? labelTimes : clockTokens(item.detail ?? item.label)).slice(0, 2);
    const mentionsIn = /clock[-\s]?in/i.test(`${item.label} ${item.detail ?? ""}`);
    const mentionsOut = /clock[-\s]?out/i.test(`${item.label} ${item.detail ?? ""}`);
    const clockIn = times[0] ? normalizeClock(times[0]) : null;
    const clockOut = times[1] ? normalizeClock(times[1]) : null;
    const subject = lunchSubject(item.detail);

    const mealGapLabel = formatMealMinutes(item.mealGapMinutes);
    const amazonMealLabel = formatMealMinutes(item.amazonMealMinutes);
    const scoredMinutes = item.mealGapMinutes ?? item.amazonMealMinutes ?? null;

    if (!clockIn && !clockOut) {
      if (scoredMinutes == null) {
        return {
          subject,
          clockIn: null,
          clockOut: null,
          lengthLabel: null,
          mealGapLabel,
          amazonMealLabel,
          status: "missing_times",
        };
      }
      return {
        subject,
        clockIn: null,
        clockOut: null,
        lengthLabel: lengthLabel(scoredMinutes),
        mealGapLabel,
        amazonMealLabel,
        status: scoredMinutes < LUNCH_SHORT_UNDER_MINUTES ? "short" : "ok",
      };
    }

    if (clockIn && !clockOut) {
      const onlyOut = mentionsOut && !mentionsIn;
      return {
        subject,
        clockIn: onlyOut ? null : clockIn,
        clockOut: onlyOut ? clockIn : null,
        lengthLabel: scoredMinutes == null ? null : lengthLabel(scoredMinutes),
        mealGapLabel,
        amazonMealLabel,
        status: onlyOut ? "missing_clock_in" : "missing_clock_out",
      };
    }

    const start = clockMinutes(clockIn!);
    const end = clockMinutes(clockOut!);
    if (start == null || end == null || end < start) {
      return {
        subject,
        clockIn,
        clockOut,
        lengthLabel: scoredMinutes == null ? null : lengthLabel(scoredMinutes),
        mealGapLabel,
        amazonMealLabel,
        status: "check_times",
      };
    }

    const minutes = end - start;
    return {
      subject,
      clockIn,
      clockOut,
      lengthLabel: lengthLabel(minutes),
      mealGapLabel,
      amazonMealLabel,
      status: minutes < LUNCH_SHORT_UNDER_MINUTES ? "short" : "ok",
    };
  });
}

export function lunchStatusLabel(status: LunchBreakStatus): string {
  switch (status) {
    case "ok":
      return "OK";
    case "short":
      return "Short";
    case "missing_clock_out":
      return "Missing clock-out";
    case "missing_clock_in":
      return "Missing clock-in";
    case "missing_times":
      return "Missing times";
    case "check_times":
      return "Check times";
  }
}
