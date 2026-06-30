import { ApiError } from "@/lib/api/errors";
import type { TimePunchType } from "@/generated/prisma/client";
import type { AttendanceStatus } from "@/lib/attendance/types";

export function deriveAttendanceStatus(
  lastPunch: { type: TimePunchType } | null
): AttendanceStatus {
  if (!lastPunch) return "CLOCKED_OUT";

  switch (lastPunch.type) {
    case "CLOCK_IN":
    case "BREAK_END":
      return "WORKING";
    case "BREAK_START":
      return "ON_BREAK";
    case "CLOCK_OUT":
    default:
      return "CLOCKED_OUT";
  }
}

const ALLOWED_TRANSITIONS: Record<AttendanceStatus, TimePunchType[]> = {
  CLOCKED_OUT: ["CLOCK_IN"],
  WORKING: ["BREAK_START", "CLOCK_OUT"],
  ON_BREAK: ["BREAK_END"],
};

export function getAllowedPunchActions(status: AttendanceStatus): TimePunchType[] {
  return ALLOWED_TRANSITIONS[status];
}

export function assertValidPunchTransition(
  status: AttendanceStatus,
  nextType: TimePunchType
): void {
  if (!ALLOWED_TRANSITIONS[status].includes(nextType)) {
    const messages: Record<AttendanceStatus, string> = {
      CLOCKED_OUT: "You must clock in before performing this action.",
      WORKING:
        "You are already on shift. Start a break or clock out before clocking in again.",
      ON_BREAK: "You are on break. End your break before performing this action.",
    };

    if (nextType === "CLOCK_IN" && status === "WORKING") {
      throw new ApiError(
        409,
        "You are already clocked in. Clock out before starting a new shift."
      );
    }

    if (nextType === "CLOCK_IN" && status === "ON_BREAK") {
      throw new ApiError(
        409,
        "You are on break. End your break and clock out before clocking in again."
      );
    }

    if (nextType === "BREAK_START" && status === "ON_BREAK") {
      throw new ApiError(409, "You are already on break.");
    }

    if (nextType === "CLOCK_OUT" && status === "ON_BREAK") {
      throw new ApiError(409, "End your break before clocking out.");
    }

    throw new ApiError(400, messages[status]);
  }
}
