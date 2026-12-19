/** Canonical route code for joins (CX012 → CX12). */
export function normalizeRouteCode(code: string): string {
  const trimmed = code.trim().toUpperCase();
  const match = trimmed.match(/^([A-Z]{1,3})0*(\d{1,4})$/);
  if (!match) return trimmed;
  return `${match[1]}${match[2]}`;
}

export function routeCodeInText(text: string): string | null {
  const match = text.trim().match(/\b([A-Z]{1,3})0*(\d{1,4})\b/i);
  if (!match) return null;
  return normalizeRouteCode(`${match[1]}${match[2]}`);
}

function clockToMinutes(token: string): number | null {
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

/** Minutes from a short phrase: "30 min" or "11:04 AM – 11:34 AM". */
export function minutesInText(text: string): number | null {
  const explicit = text.match(/(\d{1,3})\s*(?:min|minutes)\b/i);
  if (explicit) {
    const minutes = Number(explicit[1]);
    if (minutes >= 0 && minutes <= 240) return minutes;
  }

  const times = text.match(/\d{1,2}:\d{2}\s*(?:AM|PM)?/gi) ?? [];
  if (times.length < 2) return null;
  const start = clockToMinutes(times[0] ?? "");
  const end = clockToMinutes(times[1] ?? "");
  if (start == null || end == null || end < start) return null;
  const minutes = end - start;
  return minutes <= 240 ? minutes : null;
}

function minutesAfter(line: string, label: RegExp): number | null {
  const match = label.exec(line);
  if (!match) return null;
  const rest = line.slice(match.index + match[0].length);
  const stop = rest.search(/amazon\s+meal\s+break|meal\s+break|longest\s+gap/i);
  const chunk = (stop >= 0 ? rest.slice(0, stop) : rest).slice(0, 48);
  return minutesInText(chunk);
}

/**
 * Meal break is the long gap when a driver is not scanning.
 * Amazon meal break is the break Amazon itself recorded.
 */
export function readMealMinutes(line: string): {
  mealGapMinutes: number | null;
  amazonMealMinutes: number | null;
} {
  const amazonMealMinutes = minutesAfter(line, /amazon\s+meal\s+break/i);
  const withoutAmazon = line.replace(/amazon\s+meal\s+break/gi, " ");
  const mealGapMinutes = minutesAfter(withoutAmazon, /meal\s+break|longest\s+gap/i);
  return { mealGapMinutes, amazonMealMinutes };
}

export function formatMealMinutes(minutes: number | null | undefined): string | null {
  if (minutes == null || !Number.isFinite(minutes)) return null;
  return `${minutes} min`;
}
