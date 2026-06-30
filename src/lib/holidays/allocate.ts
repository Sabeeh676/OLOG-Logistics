import { allocateWeeklyOvertime } from "@/lib/timesheets/overtime";
import { roundHours } from "@/lib/timesheets/types";

export type DayAllocation = {
  regularHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  holidayHours: number;
  totalHours: number;
};

type DayInput = {
  dateKey: string;
  totalHours: number;
};

/**
 * Splits worked hours into holiday pay vs regular weekly overtime buckets.
 * Hours on a company holiday are paid as holiday time (not regular/OT/DT).
 */
export function allocatePeriodHours(
  days: DayInput[],
  holidayDateKeys: Set<string>
): DayAllocation[] {
  const placeholders: DayAllocation[] = days.map((day) => {
    const isHoliday = holidayDateKeys.has(day.dateKey);
    const totalHours = roundHours(day.totalHours);

    if (isHoliday) {
      return {
        regularHours: 0,
        overtimeHours: 0,
        doubleTimeHours: 0,
        holidayHours: totalHours,
        totalHours,
      };
    }

    return {
      regularHours: 0,
      overtimeHours: 0,
      doubleTimeHours: 0,
      holidayHours: 0,
      totalHours,
    };
  });

  const nonHolidayWorked: number[] = [];
  const nonHolidayIndices: number[] = [];

  for (let index = 0; index < days.length; index++) {
    if (!holidayDateKeys.has(days[index].dateKey)) {
      nonHolidayWorked.push(days[index].totalHours);
      nonHolidayIndices.push(index);
    }
  }

  const weeklyAllocations = allocateWeeklyOvertime(nonHolidayWorked);

  for (let index = 0; index < nonHolidayIndices.length; index++) {
    const dayIndex = nonHolidayIndices[index];
    const allocation = weeklyAllocations[index];
    placeholders[dayIndex] = {
      ...allocation,
      holidayHours: 0,
      totalHours: allocation.totalHours,
    };
  }

  return placeholders;
}
