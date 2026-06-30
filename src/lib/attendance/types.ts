import type { TimePunchType, GeofenceStatus } from "@/generated/prisma/client";

export type AttendanceStatus = "CLOCKED_OUT" | "WORKING" | "ON_BREAK";

export type TimePunchRecord = {
  id: string;
  tenantId: string;
  userId: string;
  employeeId: string;
  shiftId: string | null;
  type: TimePunchType;
  punchedAt: string;
  latitude: number | null;
  longitude: number | null;
  geofenceStatus: GeofenceStatus | null;
  distanceMeters: number | null;
  createdAt: string;
};

export type AttendanceSnapshot = {
  status: AttendanceStatus;
  allowedActions: TimePunchType[];
  lastPunch: TimePunchRecord | null;
  punches: TimePunchRecord[];
  activeShift: {
    id: string;
    startTime: string;
    endTime: string;
    location: string | null;
  } | null;
};

export const PUNCH_TYPE_LABELS: Record<TimePunchType, string> = {
  CLOCK_IN: "Clock In",
  CLOCK_OUT: "Clock Out",
  BREAK_START: "Break Start",
  BREAK_END: "Break End",
};

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  CLOCKED_OUT: "Clocked Out",
  WORKING: "On Shift",
  ON_BREAK: "On Break",
};

export const GEOFENCE_STATUS_LABELS: Record<GeofenceStatus, string> = {
  IN_BOUNDS: "In geofence",
  OUT_OF_BOUNDS: "Out of bounds",
  NOT_APPLICABLE: "No site linked",
  LOCATION_UNKNOWN: "GPS unavailable",
};

export function serializeTimePunch(punch: {
  id: string;
  tenantId: string;
  userId: string;
  employeeId: string;
  shiftId: string | null;
  type: TimePunchType;
  punchedAt: Date;
  latitude: number | null;
  longitude: number | null;
  geofenceStatus: GeofenceStatus | null;
  distanceMeters: number | null;
  createdAt: Date;
}): TimePunchRecord {
  return {
    id: punch.id,
    tenantId: punch.tenantId,
    userId: punch.userId,
    employeeId: punch.employeeId,
    shiftId: punch.shiftId,
    type: punch.type,
    punchedAt: punch.punchedAt.toISOString(),
    latitude: punch.latitude,
    longitude: punch.longitude,
    geofenceStatus: punch.geofenceStatus,
    distanceMeters: punch.distanceMeters,
    createdAt: punch.createdAt.toISOString(),
  };
}
