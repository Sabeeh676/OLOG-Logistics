import {
  formatMinutesAsTime,
} from "@/lib/shifts/work-schedule-types";

export type ShiftTemplateRecord = {
  id: string;
  tenantId: string;
  name: string;
  locationId: string | null;
  locationName: string | null;
  departmentId: string | null;
  departmentName: string | null;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  breakMinutes: number;
  notes: string | null;
  color: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export function serializeShiftTemplate(row: {
  id: string;
  tenantId: string;
  name: string;
  locationId: string | null;
  departmentId: string | null;
  startMinutes: number;
  endMinutes: number;
  breakMinutes: number;
  notes: string | null;
  color: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  location?: { name: string } | null;
  department?: { name: string } | null;
}): ShiftTemplateRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    locationId: row.locationId,
    locationName: row.location?.name ?? null,
    departmentId: row.departmentId,
    departmentName: row.department?.name ?? null,
    startTime: formatMinutesAsTime(row.startMinutes),
    endTime: formatMinutesAsTime(row.endMinutes),
    startMinutes: row.startMinutes,
    endMinutes: row.endMinutes,
    breakMinutes: row.breakMinutes,
    notes: row.notes,
    color: row.color,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
