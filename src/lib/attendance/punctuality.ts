import { LATE_GRACE_MINUTES } from "@/lib/attendance/constants";
import type { DayPunchMetrics } from "@/lib/attendance/hours";

export type PunctualityStatus =
  | "ON_TIME"
  | "LATE"
  | "ABSENT"
  | "NO_SHIFT"
  | "INCOMPLETE"
  | "OFF_DAY";

export const PUNCTUALITY_LABELS: Record<PunctualityStatus, string> = {
  ON_TIME: "On Time",
  LATE: "Late",
  ABSENT: "Absent",
  NO_SHIFT: "Unscheduled",
  INCOMPLETE: "Not Clocked In",
  OFF_DAY: "Off",
};

export function resolvePunctuality(input: {
  scheduledStart: Date | null;
  scheduledEnd?: Date | null;
  metrics: DayPunchMetrics;
  isFutureDay: boolean;
  isToday: boolean;
  now?: Date;
}): { status: PunctualityStatus; latenessMinutes: number | null } {
  const { scheduledStart, scheduledEnd, metrics, isFutureDay, isToday } = input;
  const now = input.now ?? new Date();

  if (isFutureDay) {
    return { status: "OFF_DAY", latenessMinutes: null };
  }

  if (!scheduledStart) {
    if (metrics.clockIn) {
      return { status: "NO_SHIFT", latenessMinutes: null };
    }
    return { status: "OFF_DAY", latenessMinutes: null };
  }

  if (!metrics.clockIn) {
    if (isToday) {
      if (now < scheduledStart) {
        return { status: "OFF_DAY", latenessMinutes: null };
      }
      if (scheduledEnd && now > scheduledEnd) {
        return { status: "ABSENT", latenessMinutes: null };
      }
      return { status: "INCOMPLETE", latenessMinutes: null };
    }
    return { status: "ABSENT", latenessMinutes: null };
  }

  if (!metrics.clockOut && !metrics.isOpen && !isToday) {
    return { status: "INCOMPLETE", latenessMinutes: null };
  }

  const graceMs = LATE_GRACE_MINUTES * 60_000;
  const diffMs = metrics.clockIn.getTime() - scheduledStart.getTime();

  if (diffMs <= graceMs) {
    return { status: "ON_TIME", latenessMinutes: null };
  }

  return {
    status: "LATE",
    latenessMinutes: Math.round(diffMs / 60_000),
  };
}
