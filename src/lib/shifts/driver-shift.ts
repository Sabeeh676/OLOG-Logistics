import { serializeShift, type ShiftRecord } from "@/lib/shifts/types";

export type DriverShiftRecord = ShiftRecord & {
  depotName: string | null;
  depotAddress: string | null;
  depotLatitude: number | null;
  depotLongitude: number | null;
};

export function serializeDriverShift(shift: {
  id: string;
  tenantId: string;
  employeeId: string | null;
  locationId?: string | null;
  startTime: Date;
  endTime: Date;
  status: ShiftRecord["status"];
  locationName: string | null;
  notes: string | null;
  breakMinutes: number;
  isOpen: boolean;
  createdAt: Date;
  updatedAt: Date;
  employee?: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  } | null;
  location?: {
    id: string;
    name: string;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
  } | null;
}): DriverShiftRecord {
  const base = serializeShift(shift);

  return {
    ...base,
    depotName: shift.location?.name ?? shift.locationName,
    depotAddress: shift.location?.address ?? null,
    depotLatitude: shift.location?.latitude ?? null,
    depotLongitude: shift.location?.longitude ?? null,
  };
}
