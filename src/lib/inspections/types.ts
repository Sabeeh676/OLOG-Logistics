import {
  DEFAULT_INSPECTION_CHECKLIST,
  INSPECTION_CHECKLIST_ITEMS,
  pickChecklistValues,
  hasChecklistFailure,
  hasSafetyCriticalFailure,
  type InspectionChecklistValues,
} from "@/lib/inspections/checklist";
import type { GasLevel } from "@/lib/inspections/fuel-level";

export type InspectionType = "PRE_TRIP" | "POST_TRIP" | "NEW_VEHICLE";

export type InspectionFormValues = {
  inspectionType: InspectionType;
  vehicleId: string;
  checklist: InspectionChecklistValues;
  fuelLevel: GasLevel;
  mileage: string;
  defectNotes: string;
  defectPhotos: string[];
  dashLightsOn: boolean;
  dashLightsNotes: string;
};

export type InspectionRecord = {
  id: string;
  inspectionType: InspectionType;
  status: string;
  checklist: InspectionChecklistValues;
  fuelLevel: string | null;
  mileage: number | null;
  hasDefects: boolean;
  defectNotes: string | null;
  defectPhotos: string[];
  dashLightsOn: boolean | null;
  dashLightsNotes: string | null;
  defectSeverity: string | null;
  submittedAt: string;
  inspectorName?: string | null;
  vehicle: {
    id: string;
    unitNumber: string;
    licensePlate: string | null;
  } | null;
};

export const INSPECTION_TYPE_LABELS: Record<InspectionType, string> = {
  PRE_TRIP: "Pre-Trip",
  POST_TRIP: "Post-Trip",
  NEW_VEHICLE: "New Vehicle Intake",
};

function parseStoredInspectionPhotoPaths(defectPhotos: unknown): string[] {
  if (!Array.isArray(defectPhotos)) {
    return [];
  }

  return defectPhotos.filter((value): value is string => typeof value === "string");
}

export function createEmptyInspectionForm(): InspectionFormValues {
  return {
    inspectionType: "PRE_TRIP",
    vehicleId: "",
    checklist: { ...DEFAULT_INSPECTION_CHECKLIST },
    fuelLevel: "FULL",
    mileage: "",
    defectNotes: "",
    defectPhotos: [],
    dashLightsOn: false,
    dashLightsNotes: "",
  };
}

function toIsoTimestamp(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "string" && value.trim()) {
    return value;
  }

  return new Date(value).toISOString();
}

export function serializeInspection(inspection: {
  id: string;
  inspectionType: InspectionType;
  status: string;
  tiresOk: boolean;
  brakesOk: boolean;
  lightsOk: boolean | null;
  mirrorsOk: boolean | null;
  windshieldOk: boolean | null;
  fluidsOk: boolean | null;
  signalsOk?: boolean | null;
  seatbeltOk?: boolean | null;
  wipersOk?: boolean | null;
  rearCameraOk?: boolean | null;
  doorsOk?: boolean | null;
  fuelLevel: string | null;
  mileage: number | null;
  hasDefects: boolean;
  defectNotes: string | null;
  defectPhotos?: unknown;
  dashLightsOn?: boolean | null;
  dashLightsNotes?: string | null;
  defectSeverity: string | null;
  submittedAt: Date | string;
  employee?: {
    firstName: string;
    lastName: string;
  } | null;
  vehicle?: {
    id: string;
    unitNumber: string;
    licensePlate: string | null;
  } | null;
}): InspectionRecord {
  const checklist = pickChecklistValues({
    tiresOk: inspection.tiresOk,
    lightsOk: inspection.lightsOk ?? undefined,
    signalsOk: inspection.signalsOk ?? undefined,
    seatbeltOk: inspection.seatbeltOk ?? undefined,
    fluidsOk: inspection.fluidsOk ?? undefined,
    wipersOk: inspection.wipersOk ?? undefined,
    mirrorsOk: inspection.mirrorsOk ?? undefined,
    windshieldOk: inspection.windshieldOk ?? undefined,
    rearCameraOk: inspection.rearCameraOk ?? undefined,
    doorsOk: inspection.doorsOk ?? undefined,
  });

  return {
    id: inspection.id,
    inspectionType: inspection.inspectionType,
    status: inspection.status,
    checklist,
    fuelLevel: inspection.fuelLevel,
    mileage: inspection.mileage,
    hasDefects: inspection.hasDefects,
    defectNotes: inspection.defectNotes,
    defectPhotos: parseStoredInspectionPhotoPaths(inspection.defectPhotos),
    dashLightsOn: inspection.dashLightsOn ?? null,
    dashLightsNotes: inspection.dashLightsNotes ?? null,
    defectSeverity: inspection.defectSeverity,
    submittedAt: toIsoTimestamp(inspection.submittedAt),
    inspectorName: inspection.employee
      ? `${inspection.employee.firstName} ${inspection.employee.lastName}`.trim()
      : null,
    vehicle: inspection.vehicle
      ? {
          id: inspection.vehicle.id,
          unitNumber: inspection.vehicle.unitNumber,
          licensePlate: inspection.vehicle.licensePlate,
        }
      : null,
  };
}

export function hasCriticalInspectionFailure(
  values: InspectionChecklistValues & {
    dashLightsOn?: boolean;
  }
): boolean {
  return hasChecklistFailure(values) || Boolean(values.dashLightsOn);
}

export function isSafetyCriticalInspectionFailure(
  values: InspectionChecklistValues
): boolean {
  return hasSafetyCriticalFailure(values);
}

export { INSPECTION_CHECKLIST_ITEMS };
export type { InspectionChecklistKey, InspectionChecklistValues } from "@/lib/inspections/checklist";
