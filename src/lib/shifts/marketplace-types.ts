import { formatAppShiftTimeRange } from "@/lib/format/date";
import type { ShiftRecord } from "@/lib/shifts/types";
import { serializeShift } from "@/lib/shifts/types";

export type OpenShiftRecord = ShiftRecord & {
  claimCount: number;
  myClaimStatus: "PENDING" | "APPROVED" | "REJECTED" | null;
};

export type ShiftClaimRecord = {
  id: string;
  shiftId: string;
  employeeId: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN";
  notes: string | null;
  createdAt: string;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
  shift: {
    id: string;
    startTime: string;
    endTime: string;
    location: string | null;
    status: string;
  };
};

export type ShiftSwapRecord = {
  id: string;
  status: string;
  notes: string | null;
  createdAt: string;
  requester: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
  targetEmployee: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  } | null;
  requesterShift: {
    id: string;
    startTime: string;
    endTime: string;
    location: string | null;
  };
  targetShift: {
    id: string;
    startTime: string;
    endTime: string;
    location: string | null;
  } | null;
};

export function serializeOpenShift(
  shift: Parameters<typeof serializeShift>[0] & {
    openClaims?: Array<{ employeeId: string; status: string }>;
  },
  currentEmployeeId?: string
): OpenShiftRecord {
  const base = serializeShift(shift);
  const myClaim = currentEmployeeId
    ? shift.openClaims?.find((c) => c.employeeId === currentEmployeeId)
    : undefined;

  return {
    ...base,
    claimCount: shift.openClaims?.length ?? 0,
    myClaimStatus: myClaim
      ? (myClaim.status as OpenShiftRecord["myClaimStatus"])
      : null,
  };
}

export function formatShiftLabel(startTime: string, endTime: string, location: string | null) {
  const when = formatAppShiftTimeRange(startTime, endTime);
  return location ? `${when} · ${location}` : when;
}
