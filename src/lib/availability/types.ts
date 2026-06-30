import type { AvailabilityKind } from "@/generated/prisma/client";
import {
  formatDaysOfWeek,
  formatMinutesAsTime,
} from "@/lib/shifts/work-schedule-types";

export type AvailabilityRecord = {
  id: string;
  tenantId: string;
  employeeId: string;
  employeeName: string | null;
  kind: AvailabilityKind;
  isRecurring: boolean;
  daysOfWeek: number[];
  specificDate: string | null;
  endDate: string | null;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  summary: string;
};

export function serializeAvailability(row: {
  id: string;
  tenantId: string;
  employeeId: string;
  kind: AvailabilityKind;
  isRecurring: boolean;
  daysOfWeek: number[];
  specificDate: Date | null;
  endDate: Date | null;
  startMinutes: number;
  endMinutes: number;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  employee?: {
    firstName: string;
    lastName: string;
  } | null;
}): AvailabilityRecord {
  const employeeName = row.employee
    ? `${row.employee.firstName} ${row.employee.lastName}`.trim()
    : null;

  const timeRange = `${formatMinutesAsTime(row.startMinutes)}–${formatMinutesAsTime(row.endMinutes)}`;
  const summary = row.isRecurring
    ? `${formatDaysOfWeek(row.daysOfWeek)} · ${timeRange}`
    : row.endDate && row.specificDate
      ? `${row.specificDate.toISOString().slice(0, 10)} → ${row.endDate.toISOString().slice(0, 10)} · ${timeRange}`
      : `${row.specificDate?.toISOString().slice(0, 10) ?? "—"} · ${timeRange}`;

  return {
    id: row.id,
    tenantId: row.tenantId,
    employeeId: row.employeeId,
    employeeName,
    kind: row.kind,
    isRecurring: row.isRecurring,
    daysOfWeek: row.daysOfWeek,
    specificDate: row.specificDate?.toISOString().slice(0, 10) ?? null,
    endDate: row.endDate?.toISOString().slice(0, 10) ?? null,
    startTime: formatMinutesAsTime(row.startMinutes),
    endTime: formatMinutesAsTime(row.endMinutes),
    startMinutes: row.startMinutes,
    endMinutes: row.endMinutes,
    notes: row.notes,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    summary,
  };
}
