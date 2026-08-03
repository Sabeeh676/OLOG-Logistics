import type { WorkShiftType } from "@/lib/shifts/shift-types";
import {
  DEFAULT_SHIFT_TYPE,
  parseWorkShiftType,
} from "@/lib/shifts/shift-types";

/** How many weeks ahead to auto-generate shift instances. */
export const FOREVER_WEEKS_AHEAD = 52;
export const DEFAULT_WEEKS_AHEAD = 4;

export const WEEKS_AHEAD_OPTIONS = [
  { value: 1, label: "1 week" },
  { value: 2, label: "2 weeks" },
  { value: 3, label: "3 weeks" },
  { value: 4, label: "4 weeks" },
  { value: FOREVER_WEEKS_AHEAD, label: "Forever (1 year)" },
] as const;

export type WeeksAheadOption = (typeof WEEKS_AHEAD_OPTIONS)[number]["value"];

export function formatWeeksAheadLabel(weeks: number): string {
  const option = WEEKS_AHEAD_OPTIONS.find((entry) => entry.value === weeks);
  if (option) return option.label;
  if (weeks >= FOREVER_WEEKS_AHEAD) return "Forever (1 year)";
  return `${weeks} week${weeks === 1 ? "" : "s"}`;
}

/** Map legacy / custom values onto the supported publish-duration options. */
export function normalizeWeeksAhead(weeks: number): WeeksAheadOption {
  if (weeks >= FOREVER_WEEKS_AHEAD) return FOREVER_WEEKS_AHEAD;
  if (weeks >= 4) return 4;
  if (weeks === 3) return 3;
  if (weeks === 2) return 2;
  return 1;
}

export const WEEKDAY_OPTIONS = [
  { value: 1, label: "Mon", short: "M" },
  { value: 2, label: "Tue", short: "T" },
  { value: 3, label: "Wed", short: "W" },
  { value: 4, label: "Thu", short: "T" },
  { value: 5, label: "Fri", short: "F" },
  { value: 6, label: "Sat", short: "S" },
  { value: 0, label: "Sun", short: "S" },
] as const;

export function parseTimeToMinutes(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    throw new Error("Invalid time format. Use HH:mm.");
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    throw new Error("Invalid time value.");
  }
  return hours * 60 + minutes;
}

export function formatMinutesAsTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatDaysOfWeek(days: number[]): string {
  const sorted = [...days].sort((a, b) => {
    const rank = (d: number) => (d === 0 ? 7 : d);
    return rank(a) - rank(b);
  });
  return sorted
    .map((day) => WEEKDAY_OPTIONS.find((option) => option.value === day)?.label ?? "?")
    .join(", ");
}

export type WorkScheduleRecord = {
  id: string;
  tenantId: string;
  employeeId: string;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  timeZone: string | null;
  location: string | null;
  notes: string | null;
  shiftType: WorkShiftType;
  weeksAhead: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
};

export type WorkScheduleFormValues = {
  employeeId: string;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
  location: string;
  notes: string;
  shiftType: WorkShiftType;
  weeksAhead: number;
};

export function serializeWorkSchedule(schedule: {
  id: string;
  tenantId: string;
  employeeId: string;
  daysOfWeek: number[];
  startMinutes: number;
  endMinutes: number;
  timeZone: string | null;
  locationName: string | null;
  notes: string | null;
  shiftType?: string | null;
  weeksAhead: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
}): WorkScheduleRecord {
  return {
    id: schedule.id,
    tenantId: schedule.tenantId,
    employeeId: schedule.employeeId,
    daysOfWeek: schedule.daysOfWeek,
    startTime: formatMinutesAsTime(schedule.startMinutes),
    endTime: formatMinutesAsTime(schedule.endMinutes),
    startMinutes: schedule.startMinutes,
    endMinutes: schedule.endMinutes,
    timeZone: schedule.timeZone,
    location: schedule.locationName,
    notes: schedule.notes,
    shiftType: parseWorkShiftType(schedule.shiftType, DEFAULT_SHIFT_TYPE),
    weeksAhead: schedule.weeksAhead,
    isActive: schedule.isActive,
    createdAt: schedule.createdAt.toISOString(),
    updatedAt: schedule.updatedAt.toISOString(),
    employee: schedule.employee,
  };
}
