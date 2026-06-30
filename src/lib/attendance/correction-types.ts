import type { CorrectionRequestStatus, TimePunchType } from "@/generated/prisma/client";

export type TimecardCorrectionRecord = {
  id: string;
  tenantId: string;
  employeeId: string;
  userId: string;
  timesheetId: string | null;
  timePunchId: string | null;
  shiftId: string | null;
  requestedType: TimePunchType;
  requestedTime: string;
  reason: string;
  status: CorrectionRequestStatus;
  reviewedById: string | null;
  reviewedAt: string | null;
  rejectionNote: string | null;
  createdAt: string;
  updatedAt: string;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    employeeCode: string;
  };
};

export const CORRECTION_STATUS_LABELS: Record<CorrectionRequestStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export const CORRECTION_STATUS_STYLES: Record<CorrectionRequestStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  APPROVED: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-red-50 text-red-700",
};

export const CORRECTION_TYPE_LABELS: Record<"CLOCK_IN" | "CLOCK_OUT", string> = {
  CLOCK_IN: "Clock In",
  CLOCK_OUT: "Clock Out",
};

export function serializeTimecardCorrection(row: {
  id: string;
  tenantId: string;
  employeeId: string;
  userId: string;
  timesheetId: string | null;
  timePunchId: string | null;
  shiftId: string | null;
  requestedType: TimePunchType;
  requestedTime: Date;
  reason: string;
  status: CorrectionRequestStatus;
  reviewedById: string | null;
  reviewedAt: Date | null;
  rejectionNote: string | null;
  createdAt: Date;
  updatedAt: Date;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    employeeCode: string;
  };
}): TimecardCorrectionRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    employeeId: row.employeeId,
    userId: row.userId,
    timesheetId: row.timesheetId,
    timePunchId: row.timePunchId,
    shiftId: row.shiftId,
    requestedType: row.requestedType,
    requestedTime: row.requestedTime.toISOString(),
    reason: row.reason,
    status: row.status,
    reviewedById: row.reviewedById,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    rejectionNote: row.rejectionNote,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    employee: row.employee,
  };
}
