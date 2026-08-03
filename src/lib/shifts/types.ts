import { formatFullName } from "@/lib/employees/types";
import { formatAppShiftTimeRange } from "@/lib/format/date";
import { isDriverCompliant } from "@/lib/dispatch/compliance-utils";
import type { ShiftDutyType } from "@/lib/shifts/shift-types";
import {
  DEFAULT_SHIFT_TYPE,
  parseShiftDutyType,
} from "@/lib/shifts/shift-types";

export type ShiftStatus = "UNASSIGNED" | "ASSIGNED" | "COMPLETED" | "CANCELLED";

export type ShiftEmployeeSummary = {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
};

export type ShiftRecord = {
  id: string;
  tenantId: string;
  startTime: string;
  endTime: string;
  status: ShiftStatus;
  assignedEmployeeId: string | null;
  locationId: string | null;
  location: string | null;
  notes: string | null;
  shiftType: ShiftDutyType;
  breakMinutes: number;
  isOpen: boolean;
  publishedAt: string | null;
  isDraft: boolean;
  createdAt: string;
  updatedAt: string;
  employee: ShiftEmployeeSummary | null;
};

export type AssignableShiftEmployee = {
  id: string;
  label: string;
  employeeCode: string;
  compliant: boolean;
  licenseExpiration: string | null;
};

export type ShiftFormValues = {
  startTime: string;
  endTime: string;
  assignedEmployeeId: string;
  locationId: string;
  location: string;
  notes: string;
  shiftType: ShiftDutyType;
};

export const SHIFT_STATUS_LABELS: Record<ShiftStatus, string> = {
  UNASSIGNED: "Unassigned",
  ASSIGNED: "Assigned",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const SHIFT_STATUS_STYLES: Record<ShiftStatus, string> = {
  UNASSIGNED: "bg-amber-50 text-amber-800",
  ASSIGNED: "bg-blue-50 text-blue-800",
  COMPLETED: "bg-emerald-50 text-emerald-700",
  CANCELLED: "bg-slate-100 text-slate-600",
};

export function parseShiftDateTime(value: string): Date {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid date/time value.");
  }
  return parsed;
}

/** Convert a datetime-local input value to UTC ISO for API payloads. */
export function dateTimeLocalToIso(value: string): string {
  return parseShiftDateTime(value).toISOString();
}

export function toDateTimeLocalValue(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

export function formatShiftTimeRange(startTime: string, endTime: string): string {
  return formatAppShiftTimeRange(startTime, endTime);
}

export function deriveShiftStatus(
  assignedEmployeeId: string | null | undefined,
  requestedStatus?: ShiftStatus
): ShiftStatus {
  if (requestedStatus === "COMPLETED" || requestedStatus === "CANCELLED") {
    return requestedStatus;
  }
  return assignedEmployeeId ? "ASSIGNED" : "UNASSIGNED";
}

export function serializeShift(shift: {
  id: string;
  tenantId: string;
  employeeId: string | null;
  locationId?: string | null;
  startTime: Date;
  endTime: Date;
  status: ShiftStatus;
  locationName: string | null;
  notes: string | null;
  shiftType?: string | null;
  breakMinutes: number;
  isOpen: boolean;
  publishedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  employee?: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  } | null;
}): ShiftRecord {
  const publishedAt = shift.publishedAt?.toISOString() ?? null;
  return {
    id: shift.id,
    tenantId: shift.tenantId,
    startTime: shift.startTime.toISOString(),
    endTime: shift.endTime.toISOString(),
    status: shift.status,
    assignedEmployeeId: shift.employeeId,
    locationId: shift.locationId ?? null,
    location: shift.locationName,
    notes: shift.notes,
    shiftType: parseShiftDutyType(shift.shiftType, DEFAULT_SHIFT_TYPE),
    breakMinutes: shift.breakMinutes,
    isOpen: shift.isOpen,
    publishedAt,
    isDraft: publishedAt === null,
    createdAt: shift.createdAt.toISOString(),
    updatedAt: shift.updatedAt.toISOString(),
    employee: shift.employee
      ? {
          id: shift.employee.id,
          firstName: shift.employee.firstName,
          lastName: shift.employee.lastName,
          employeeCode: shift.employee.employeeCode,
        }
      : null,
  };
}

export function shiftToFormValues(shift: ShiftRecord): ShiftFormValues {
  return {
    startTime: toDateTimeLocalValue(shift.startTime),
    endTime: toDateTimeLocalValue(shift.endTime),
    assignedEmployeeId: shift.assignedEmployeeId ?? "",
    locationId: shift.locationId ?? "",
    location: shift.location ?? "",
    notes: shift.notes ?? "",
    shiftType: shift.shiftType ?? DEFAULT_SHIFT_TYPE,
  };
}

export function toAssignableShiftEmployee(employee: {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  isActive: boolean;
  licenseExpiration: Date | null;
}): AssignableShiftEmployee {
  const compliant = isDriverCompliant(employee);
  const name = formatFullName(employee.firstName, employee.lastName);

  return {
    id: employee.id,
    employeeCode: employee.employeeCode,
    label: compliant ? `${name} (${employee.employeeCode})` : `${name} — Non-Compliant`,
    compliant,
    licenseExpiration: employee.licenseExpiration?.toISOString() ?? null,
  };
}

export function getWeekStart(date: Date): Date {
  const start = new Date(date);
  const day = start.getDay();
  start.setDate(start.getDate() - day);
  start.setHours(0, 0, 0, 0);
  return start;
}

export function getWeekDays(anchor: Date): Date[] {
  const weekStart = getWeekStart(anchor);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(weekStart);
    day.setDate(weekStart.getDate() + index);
    return day;
  });
}

export function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function shiftOccursOnDay(shift: ShiftRecord, day: Date): boolean {
  const start = new Date(shift.startTime);
  return isSameCalendarDay(start, day);
}
