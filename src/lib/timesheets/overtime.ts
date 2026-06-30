import { roundHours } from "@/lib/timesheets/types";

/** Standard straight-time hours per work day. */
export const DAILY_REGULAR_HOURS_CAP = 8;

/** Daily overtime band above regular (hours 8–12). */
export const DAILY_OVERTIME_HOURS_CAP = 4;

/** Standard straight-time hours per work week. */
export const WEEKLY_REGULAR_HOURS_CAP = 40;

export type DayHourAllocation = {
  regularHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  totalHours: number;
};

/** Splits a single day's worked hours into regular, overtime, and double-time. */
export function allocateDailyHours(workedHours: number): DayHourAllocation {
  const totalHours = roundHours(workedHours);

  if (totalHours <= 0) {
    return {
      regularHours: 0,
      overtimeHours: 0,
      doubleTimeHours: 0,
      totalHours: 0,
    };
  }

  const regularHours = roundHours(Math.min(totalHours, DAILY_REGULAR_HOURS_CAP));
  const afterRegular = roundHours(totalHours - regularHours);
  const overtimeHours = roundHours(
    Math.min(afterRegular, DAILY_OVERTIME_HOURS_CAP)
  );
  const doubleTimeHours = roundHours(
    Math.max(0, afterRegular - DAILY_OVERTIME_HOURS_CAP)
  );

  return {
    regularHours,
    overtimeHours,
    doubleTimeHours,
    totalHours,
  };
}

/**
 * Applies daily overtime rules, then converts weekly regular hours over 40
 * into additional overtime (chronological week, excess trimmed from latest days).
 */
export function allocateWeeklyOvertime(
  dailyWorkedHours: number[]
): DayHourAllocation[] {
  const allocations = dailyWorkedHours.map(allocateDailyHours);

  const weeklyRegular = roundHours(
    allocations.reduce((sum, day) => sum + day.regularHours, 0)
  );

  if (weeklyRegular <= WEEKLY_REGULAR_HOURS_CAP) {
    return allocations;
  }

  let excessRegular = roundHours(weeklyRegular - WEEKLY_REGULAR_HOURS_CAP);

  for (let index = allocations.length - 1; index >= 0 && excessRegular > 0; index--) {
    const day = allocations[index];
    const shift = roundHours(Math.min(day.regularHours, excessRegular));
    day.regularHours = roundHours(day.regularHours - shift);
    day.overtimeHours = roundHours(day.overtimeHours + shift);
    excessRegular = roundHours(excessRegular - shift);
  }

  return allocations;
}
