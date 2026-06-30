import { toLeaveDateKey } from "@/lib/leave/hours";

/** Days/shifts where the employee actually worked (clock-in recorded). */
export type SchedulingWorkOverrides = {
  workedShiftIds: Set<string>;
  workedDayKeys: Set<string>;
};

export function workDayKey(employeeId: string, date: Date | string): string {
  const key =
    typeof date === "string" ? date.slice(0, 10) : toLeaveDateKey(date);
  return `${employeeId}:${key}`;
}

export function hasWorkedOnDay(
  overrides: SchedulingWorkOverrides | undefined,
  employeeId: string,
  date: Date
): boolean {
  if (!overrides) return false;
  return overrides.workedDayKeys.has(workDayKey(employeeId, date));
}

export function toSchedulingWorkOverrides(input: {
  workedShiftIds: string[];
  workedDayKeys: string[];
}): SchedulingWorkOverrides {
  return {
    workedShiftIds: new Set(input.workedShiftIds),
    workedDayKeys: new Set(input.workedDayKeys),
  };
}
