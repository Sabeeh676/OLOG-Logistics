export type InspectionType = "PRE_TRIP" | "POST_TRIP";

export type InspectionFormValues = {
  inspectionType: InspectionType;
  vehicleId: string;
  tiresOk: boolean;
  brakesOk: boolean;
  lightsOk: boolean;
  fluidsOk: boolean;
  fuelLevel: string;
  mileage: string;
  defectNotes: string;
};

export type InspectionRecord = {
  id: string;
  inspectionType: InspectionType;
  status: string;
  tiresOk: boolean;
  brakesOk: boolean;
  lightsOk: boolean | null;
  fluidsOk: boolean | null;
  fuelLevel: string | null;
  mileage: number | null;
  hasDefects: boolean;
  defectNotes: string | null;
  defectSeverity: string | null;
  submittedAt: string;
  vehicle: {
    id: string;
    unitNumber: string;
    licensePlate: string | null;
  } | null;
};

export const INSPECTION_TYPE_LABELS: Record<InspectionType, string> = {
  PRE_TRIP: "Pre-Trip",
  POST_TRIP: "Post-Trip",
};

export function serializeInspection(inspection: {
  id: string;
  inspectionType: InspectionType;
  status: string;
  tiresOk: boolean;
  brakesOk: boolean;
  lightsOk: boolean | null;
  fluidsOk: boolean | null;
  fuelLevel: string | null;
  mileage: number | null;
  hasDefects: boolean;
  defectNotes: string | null;
  defectSeverity: string | null;
  submittedAt: Date;
  vehicle?: {
    id: string;
    unitNumber: string;
    licensePlate: string | null;
  } | null;
}): InspectionRecord {
  return {
    id: inspection.id,
    inspectionType: inspection.inspectionType,
    status: inspection.status,
    tiresOk: inspection.tiresOk,
    brakesOk: inspection.brakesOk,
    lightsOk: inspection.lightsOk,
    fluidsOk: inspection.fluidsOk,
    fuelLevel: inspection.fuelLevel,
    mileage: inspection.mileage,
    hasDefects: inspection.hasDefects,
    defectNotes: inspection.defectNotes,
    defectSeverity: inspection.defectSeverity,
    submittedAt: inspection.submittedAt.toISOString(),
    vehicle: inspection.vehicle
      ? {
          id: inspection.vehicle.id,
          unitNumber: inspection.vehicle.unitNumber,
          licensePlate: inspection.vehicle.licensePlate,
        }
      : null,
  };
}

export function hasCriticalInspectionFailure(values: {
  tiresOk: boolean;
  brakesOk: boolean;
  lightsOk: boolean;
  fluidsOk: boolean;
}): boolean {
  return !values.tiresOk || !values.brakesOk || !values.lightsOk || !values.fluidsOk;
}
