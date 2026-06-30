import type { LeaveRequestStatus, LeaveType } from "@/generated/prisma/client";

export type LeaveRequestRecord = {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  totalHours: number;
  status: LeaveRequestStatus;
  reason: string | null;
  approvedById: string | null;
  approvedAt: string | null;
  rejectionNote: string | null;
  insufficientBalance: boolean;
  createdAt: string;
  updatedAt: string;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    employeeCode: string;
  };
  approvedBy: {
    id: string;
    email: string;
  } | null;
};

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  VACATION: "Vacation",
  SICK: "Sick",
  PTO: "PTO",
  PERSONAL: "Personal",
  UNPAID: "Unpaid",
};

export const LEAVE_STATUS_LABELS: Record<LeaveRequestStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export const LEAVE_STATUS_STYLES: Record<LeaveRequestStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  APPROVED: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-red-50 text-red-700",
};

export const STANDARD_HOURS_PER_LEAVE_DAY = 8;

export function formatLeaveHours(hours: number): string {
  return `${hours.toFixed(1)}h`;
}
