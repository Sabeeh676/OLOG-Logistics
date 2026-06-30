export type LiveDriverRecord = {
  employeeId: string;
  employeeCode: string;
  name: string;
  status: "WORKING" | "ON_BREAK";
  shiftId: string | null;
  shiftLocation: string | null;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  recordedAt: string;
  stale: boolean;
};

export type LocationHistoryPoint = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  recordedAt: string;
};

export type LocationHistoryRecord = {
  employeeId: string;
  employeeCode: string;
  name: string;
  points: LocationHistoryPoint[];
};

export const LIVE_GPS_STALE_MINUTES = 15;
export const LOCATION_PING_MIN_INTERVAL_MS = 30_000;
