const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseReconDay(value: string): Date | null {
  if (!DAY.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}

export function isReconSunday(value: string): boolean {
  const date = parseReconDay(value);
  return !!date && date.getUTCDay() === 0;
}

/** ISO week label for a Sunday start date (Amazon Harmony / plugin). */
export function amazonWeekOfSunday(sunday: string): { year: number; week: number; label: string } | null {
  if (!isReconSunday(sunday)) return null;
  const date = parseReconDay(sunday)!;
  const thursday = new Date(date.getTime() + 4 * 86_400_000);
  const year = thursday.getUTCFullYear();
  const jan1 = Date.UTC(year, 0, 1);
  const week = 1 + Math.floor((thursday.getTime() - jan1) / 86_400_000 / 7);
  return { year, week, label: `${year}-W${String(week).padStart(2, "0")}` };
}

/** Prior completed week (Sunday) relative to a board date YYYY-MM-DD. */
export function priorWeekSunday(boardDate: string): string | null {
  const date = parseReconDay(boardDate);
  if (!date) return null;
  const dow = date.getUTCDay();
  const thisSunday = new Date(date);
  thisSunday.setUTCDate(date.getUTCDate() - dow);
  const prev = new Date(thisSunday);
  prev.setUTCDate(thisSunday.getUTCDate() - 7);
  return prev.toISOString().slice(0, 10);
}

export function todayDateKeyUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function defaultReconSunday(): string {
  return priorWeekSunday(todayDateKeyUtc()) ?? todayDateKeyUtc();
}