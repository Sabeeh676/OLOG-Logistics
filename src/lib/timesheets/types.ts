import type { TimesheetStatus } from "@/generated/prisma/client";
import type { TimePunchRecord } from "@/lib/attendance/types";

export type TimesheetEntryRecord = {
  id: string;
  timesheetId: string;
  employeeId: string;
  shiftId: string | null;
  date: string;
  regularHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  holidayHours: number;
  totalHours: number;
  breakMinutes: number;
  shift: {
    id: string;
    startTime: string;
    endTime: string;
    location: string | null;
  } | null;
};

export type TimesheetRecord = {
  id: string;
  tenantId: string;
  employeeId: string;
  periodStart: string;
  periodEnd: string;
  regularHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  holidayHours: number;
  totalHours: number;
  status: TimesheetStatus;
  approvedById: string | null;
  approvedAt: string | null;
  submittedAt: string | null;
  exportedAt: string | null;
  rejectionNote: string | null;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  approvedBy: {
    id: string;
    email: string;
  } | null;
  entries: TimesheetEntryRecord[];
};

export type TimesheetDetailRecord = TimesheetRecord & {
  punchesByDate: Record<string, TimePunchRecord[]>;
};

export const TIMESHEET_STATUS_LABELS: Record<TimesheetStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  EXPORTED: "Exported",
};

export const TIMESHEET_STATUS_STYLES: Record<TimesheetStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  SUBMITTED: "bg-blue-50 text-blue-800",
  APPROVED: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-red-50 text-red-700",
  EXPORTED: "bg-violet-50 text-violet-800",
};

export function roundHours(hours: number): number {
  return Math.round(hours * 100) / 100;
}

export function formatHours(hours: number): string {
  return `${roundHours(hours).toFixed(2)}h`;
}
